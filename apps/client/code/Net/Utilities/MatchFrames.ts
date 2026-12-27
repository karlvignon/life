import { PICKUP_KINDS } from "@/shared/content/loots";
import type { ActiveModifierEntry } from "@/shared/content/activeModifiers";
import { decodeBehaviorInstances } from "@/shared/content/behaviorInstances";
import type { BehaviorInstance } from "@/shared/content/behaviors";
import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import { unpackIndex } from "@/shared/content/map/grid";
import { lifeIdOf } from "@/shared/content/lives";
import {
  matchSettingsOf,
  resolveLobbyConfig,
  type LobbyConfig,
} from "@/shared/content/lobbyConfig";
import {
  NEUTRAL_OWNER_RANK,
  NEUTRAL_PLAYER_ID,
  type PlayerId,
} from "@/shared/content/players";
import type { RosterPlayerConfig } from "@/shared/content/roster";
import { SIMULATION_TICK_MS } from "@/shared/content/simulationSpeed";
import { NEUTRAL_TEAM_ID, type TeamId } from "@/shared/content/teams";
import type { SeasonName } from "@/shared/content/weather";
import {
  NO_WAYPOINT,
  type CellSchema,
  type CreatedCardSchema,
  type MatchSchema,
  type ModifierSchema,
  type PickupSchema,
  type SporeSchema,
} from "@/shared/schema/MatchSchema";
import type { CellRecord } from "../../Core/Contracts/Cell.contract";
import type { PickupRecord } from "../../Loots/main";
import type { SporeRecord } from "../../Map/main";
import type {
  GameFact,
  ReplicationFrame,
  SessionState,
  SessionWelcome,
  WorldDelta,
} from "../Types/Protocol.type";

/**
 * Lecture de l'état synchronisé d'une room (`MatchSchema`) : ce que le
 * client en refait pour ses répliques. C'est le pendant de `syncMatch` côté
 * serveur, et le seul endroit du client qui connaît la forme du Schema.
 */

/** Clés (`cells`, `spores`, `pickups`, `modifiers`) de ce que l'état reçu a changé. */
export interface TouchedKeys {
  readonly cells: Iterable<string>;
  readonly spores: Iterable<string>;
  readonly pickups: Iterable<string>;
  readonly modifiers: Iterable<string>;
}

export interface FrameOptions {
  /** Ce qui a changé depuis la trame précédente ; `null` : tout relire. */
  readonly touched: TouchedKeys | null;
  /** Cartes créées que les trames précédentes ont déjà données. */
  readonly knownCreatedCards: number;
  /** Ce que le serveur a annoncé depuis la trame précédente. */
  readonly facts?: ReadonlyArray<GameFact>;
}

/** Configuration du lobby, telle que l'état de la room la porte. */
export function lobbyConfigOf(state: MatchSchema): LobbyConfig {
  return resolveLobbyConfig(Object.fromEntries(state.config.entries()));
}

/** Joueurs de la partie, dans l'ordre de leur rang. */
function playersOf(state: MatchSchema): RosterPlayerConfig[] {
  return [...state.players.entries()]
    .sort(([, left], [, right]) => left.rank - right.rank)
    .map(([id, player]) => ({
      id,
      label: player.label,
      teamId: player.teamId,
      maximumStamina: player.maximumStamina,
      initialStamina: player.stamina,
    }));
}

/**
 * Ce qu'il faut pour monter le monde d'un client sur une partie lancée :
 * ses règles, lues dans la configuration de la room, et ses joueurs, qui
 * sont les comptes assis. `playerId` est celui que ce client incarne.
 */
export function welcomeOf(
  state: MatchSchema,
  playerId: PlayerId,
): SessionWelcome {
  return {
    rules: {
      ...matchSettingsOf(lobbyConfigOf(state)),
      players: playersOf(state),
      cardRules: {
        staminaCostsDisabled: state.cardRules.staminaCostsDisabled,
      },
    },
    controlledPlayers: [playerId],
    tickMs: SIMULATION_TICK_MS,
  };
}

/** Trame que les répliques du client appliquent, lue dans l'état reçu. */
export function frameOf(
  state: MatchSchema,
  { touched, knownCreatedCards, facts }: FrameOptions,
): ReplicationFrame {
  const world = touched
    ? changedWorldOf(state, touched, knownCreatedCards)
    : wholeWorldOf(state);
  return {
    tick: state.tick,
    state: sessionStateOf(state),
    ...(world && { world }),
    ...(facts && facts.length > 0 && { facts }),
  };
}

function sessionStateOf(state: MatchSchema): SessionState {
  const { weather } = state;
  const players = [...state.players.entries()];
  return {
    clock: {
      cycle: state.clock.cycle,
      stepsPerSecond: state.clock.stepsPerSecond,
    },
    players: players.map(([playerId, { stamina }]) => ({ playerId, stamina })),
    objectives: {
      points: players.map(([playerId, { points }]) => ({ playerId, points })),
      // Vide tant que la partie se joue.
      winnerTeamId: state.winnerTeamId || null,
    },
    cards: {
      // Une main est privée : seule celle que ce client a reçue est là.
      hands: players.flatMap(([playerId, { hand, ownCards }]) =>
        hand
          ? [
              {
                playerId,
                cardIds: [...hand],
                ownCardIds: [...(ownCards ?? [])],
              },
            ]
          : [],
      ),
      rules: { staminaCostsDisabled: state.cardRules.staminaCostsDisabled },
    },
    // Un waypoint est privé : seul celui que ce client a reçu est là.
    waypoints: players.flatMap(([playerId, { waypoint }]) =>
      waypoint === undefined
        ? []
        : [
            {
              playerId,
              position:
                waypoint === NO_WAYPOINT
                  ? null
                  : unpackIndex(waypoint, widthOf(state)),
            },
          ],
    ),
    weather: {
      snapshot: {
        cycle: weather.cycle,
        season: weather.season as SeasonName,
        windStrength: weather.windStrength,
        degrees: weather.degrees,
      },
      override: weather.hasOverride
        ? {
            enabled: weather.overrideEnabled,
            windStrength: weather.overrideWindStrength,
            degrees: weather.overrideDegrees,
          }
        : null,
    },
  };
}

function wholeWorldOf(state: MatchSchema): WorldDelta {
  const read = cellReader(state);
  const upserts: CellRecord[] = [];
  state.cells.forEach((cell, key) => upserts.push(read(cell, key)));
  const readSpore = sporeReader(state);
  const spores: SporeRecord[] = [];
  state.spores.forEach((spore, key) => spores.push(readSpore(spore, key)));
  const added: ActiveModifierEntry[] = [];
  const width = widthOf(state);
  const pickups: PickupRecord[] = [];
  state.pickups.forEach((pickup, key) =>
    pickups.push(pickupOf(pickup, key, width)),
  );
  state.modifiers.forEach((modifier, key) =>
    added.push(modifierOf(modifier, key, width)),
  );
  return {
    full: true,
    cells: { upserts, removed: [] },
    spores: { upserts: spores, removed: [] },
    pickups: { upserts: pickups, removed: [] },
    // Dans l'ordre de pose, comme chez l'autorité.
    modifiers: { added: added.sort((a, b) => a.id - b.id), removed: [] },
    createdCards: [...state.createdCards].map(draftOf),
  };
}

function changedWorldOf(
  state: MatchSchema,
  touched: TouchedKeys,
  knownCreatedCards: number,
): WorldDelta | null {
  const read = cellReader(state);
  const upserts: CellRecord[] = [];
  const removedCells: number[] = [];
  for (const key of touched.cells) {
    const cell = state.cells.get(key);
    if (cell) upserts.push(read(cell, key));
    else removedCells.push(Number(key));
  }
  const readSpore = sporeReader(state);
  const spores: SporeRecord[] = [];
  const removedSpores: number[] = [];
  for (const key of touched.spores) {
    const spore = state.spores.get(key);
    if (spore) spores.push(readSpore(spore, key));
    else removedSpores.push(Number(key));
  }
  const width = widthOf(state);
  const pickups: PickupRecord[] = [];
  const removedPickups: number[] = [];
  for (const key of touched.pickups) {
    const pickup = state.pickups.get(key);
    if (pickup) pickups.push(pickupOf(pickup, key, width));
    else removedPickups.push(Number(key));
  }
  const added: ActiveModifierEntry[] = [];
  const removedModifiers: number[] = [];
  for (const key of touched.modifiers) {
    const modifier = state.modifiers.get(key);
    if (modifier) added.push(modifierOf(modifier, key, width));
    else removedModifiers.push(Number(key));
  }
  const createdCards = [...state.createdCards]
    .slice(knownCreatedCards)
    .map(draftOf);
  if (
    upserts.length +
      removedCells.length +
      spores.length +
      removedSpores.length +
      pickups.length +
      removedPickups.length +
      added.length +
      removedModifiers.length +
      createdCards.length ===
    0
  ) {
    return null;
  }
  return {
    full: false,
    cells: { upserts, removed: removedCells },
    spores: { upserts: spores, removed: removedSpores },
    pickups: { upserts: pickups, removed: removedPickups },
    modifiers: {
      added: added.sort((a, b) => a.id - b.id),
      removed: removedModifiers,
    },
    createdCards,
  };
}

function widthOf(state: MatchSchema): number {
  return lobbyConfigOf(state).gridWidth;
}

/** Joueur et équipe que désigne chaque rang, le rang neutre compris. */
function ownersOf(
  state: MatchSchema,
): ReadonlyArray<{ playerId: PlayerId; teamId: TeamId } | undefined> {
  const owners: { playerId: PlayerId; teamId: TeamId }[] = [];
  owners[NEUTRAL_OWNER_RANK] = {
    playerId: NEUTRAL_PLAYER_ID,
    teamId: NEUTRAL_TEAM_ID,
  };
  state.players.forEach((player, playerId) => {
    owners[player.rank] = { playerId, teamId: player.teamId };
  });
  return owners;
}

/**
 * Lecteur des cellules de cet état. Une cellule désigne son joueur par son
 * rang, et sa case par sa clé : l'identité et l'équipe du joueur, comme sa
 * position, s'en déduisent. Le rang neutre est celui d'une cellule que
 * personne ne tient (un sacred-tree pas encore capturé).
 */
function cellReader(
  state: MatchSchema,
): (cell: CellSchema, key: string) => CellRecord {
  const width = widthOf(state);
  const owners = ownersOf(state);
  return (cell, key) => {
    const owner = owners[cell.owner];
    if (!owner) throw new Error(`cell ${key} belongs to an unknown player`);
    return {
      ...unpackIndex(Number(key), width),
      lifeId: lifeIdOf(cell.sequence),
      essenceId: cell.essenceId,
      life: cell.life,
      maximumLife: cell.maximumLife,
      reproductionPoints: cell.reproductionPoints,
      playerId: owner.playerId,
      teamId: owner.teamId,
      rotationDegrees: cell.rotationDegrees,
      behaviors: behaviorsOf(cell.behaviors),
      bornAtCycle: cell.bornAtCycle,
    };
  };
}

/**
 * Lecteur des spores de cet état : comme une cellule, un spore désigne son
 * joueur par son rang et sa case par sa clé.
 */
function sporeReader(
  state: MatchSchema,
): (spore: SporeSchema, key: string) => SporeRecord {
  const width = widthOf(state);
  const owners = ownersOf(state);
  return (spore, key) => {
    const owner = owners[spore.owner];
    if (!owner) throw new Error(`spore ${key} belongs to an unknown player`);
    return {
      ...unpackIndex(Number(key), width),
      playerId: owner.playerId,
      teamId: owner.teamId,
    };
  };
}

/** Un pickup dit son type par son rang dans `PICKUP_KINDS`. */
function pickupOf(
  pickup: PickupSchema,
  key: string,
  width: number,
): PickupRecord {
  const kind = PICKUP_KINDS[pickup.kind];
  if (!kind) throw new Error(`pickup ${key} has an unknown kind`);
  return { ...unpackIndex(Number(key), width), kind };
}

/** Comportements déjà décodés, par leur chaîne : beaucoup de cellules la partagent. */
const decodedBehaviors = new Map<string, ReadonlyArray<BehaviorInstance>>();
const DECODED_BEHAVIORS_LIMIT = 4096;

function behaviorsOf(encoded: string): ReadonlyArray<BehaviorInstance> {
  let behaviors = decodedBehaviors.get(encoded);
  if (!behaviors) {
    if (decodedBehaviors.size >= DECODED_BEHAVIORS_LIMIT) {
      decodedBehaviors.clear();
    }
    behaviors = Object.freeze(
      decodeBehaviorInstances(encoded).map((behavior) =>
        Object.freeze(behavior),
      ),
    );
    decodedBehaviors.set(encoded, behaviors);
  }
  return behaviors;
}

function modifierOf(
  modifier: ModifierSchema,
  key: string,
  width: number,
): ActiveModifierEntry {
  return {
    id: Number(key),
    target:
      modifier.tile >= 0
        ? { kind: "tile", ...unpackIndex(modifier.tile, width) }
        : { kind: "cell", lifeId: lifeIdOf(modifier.cell) },
    modifier: {
      attribute:
        modifier.attribute as ActiveModifierEntry["modifier"]["attribute"],
      operation:
        modifier.operation as ActiveModifierEntry["modifier"]["operation"],
      value: modifier.value,
      key: modifier.key,
      sourceLifeId: lifeIdOf(modifier.source),
      sourceEssenceId: modifier.sourceEssenceId,
      sourceX: modifier.sourceX,
      sourceY: modifier.sourceY,
    },
    expiresAfterCycle:
      modifier.expiresAfterCycle < 0 ? null : modifier.expiresAfterCycle,
    boundToSourceLifeId:
      modifier.boundTo === 0 ? null : lifeIdOf(modifier.boundTo),
  };
}

type DraftCell = CustomCardDraft["cells"][number];

/** Brouillon de la carte créée : de quoi la refaire comme chez l'autorité. */
function draftOf(card: CreatedCardSchema): CustomCardDraft {
  return {
    id: card.id,
    label: card.label,
    cells: [...card.cells].map((cell) => ({
      x: cell.x,
      y: cell.y,
      familyId: cell.familyId as DraftCell["familyId"],
      ...(cell.essenceId && { essenceId: cell.essenceId }),
      ...(cell.powerIds.length > 0 && {
        powerIds: [...cell.powerIds] as NonNullable<DraftCell["powerIds"]>,
      }),
    })),
  };
}
