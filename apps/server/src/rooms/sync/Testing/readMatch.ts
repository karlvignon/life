import type { ActiveModifierEntry } from "@/shared/content/activeModifiers";
import { PICKUP_KINDS } from "@/shared/content/loots";
import { decodeBehaviorInstances } from "@/shared/content/behaviorInstances";
import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import { packIndex, unpackIndex } from "@/shared/content/map/grid";
import { lifeIdOf } from "@/shared/content/lives";
import {
  NEUTRAL_OWNER_RANK,
  NEUTRAL_PLAYER_ID,
} from "@/shared/content/players";
import { NEUTRAL_TEAM_ID } from "@/shared/content/teams";
import { pointsOf } from "../../../engine/objectives/objectives";
import type { CellState } from "../../../engine/board/board";
import type { MatchState } from "../../../engine/types";
import type { MatchSchema } from "@/shared/schema/MatchSchema";

/** Une partie en données simples, comparable d'un côté à l'autre du réseau. */
export interface ReadMatch {
  tick: number;
  /** Équipe gagnante ; null tant que la partie se joue. */
  winnerTeamId: string | null;
  clock: { cycle: number; stepsPerSecond: number };
  weather: {
    snapshot: MatchState["weather"]["snapshot"];
    override: MatchState["weather"]["override"];
  };
  cardRules: MatchState["cards"]["rules"];
  players: {
    id: string;
    label: string;
    teamId: string;
    stamina: number;
    maximumStamina: number;
    handCount: number;
    points: number;
  }[];
  /**
   * Par index de case. Sans ce que le moteur garde pour lui : `newborn` et
   * `origin` ne servent qu'à ses règles, aucun client ne les lit.
   */
  cells: Omit<CellState, "newborn" | "origin">[];
  /** Par index de case. */
  spores: { x: number; y: number; playerId: string; teamId: string }[];
  /** Par index de case. */
  pickups: { x: number; y: number; kind: string | undefined }[];
  /** Par rang de pose. */
  modifiers: ActiveModifierEntry[];
  createdCards: CustomCardDraft[];
}

/** Brouillon sans ses champs vides : absents ou vides, c'est la même carte. */
function tidyDraft(draft: CustomCardDraft): CustomCardDraft {
  return {
    id: draft.id,
    label: draft.label,
    cells: draft.cells.map(({ x, y, familyId, essenceId, powerIds }) => ({
      x,
      y,
      familyId,
      ...(essenceId && { essenceId }),
      ...(powerIds?.length && { powerIds: [...powerIds] }),
    })),
  };
}

/** Ce que le moteur tient, sous la forme que les clients doivent retrouver. */
export function readEngine(state: MatchState): ReadMatch {
  const { width } = state.board;
  return {
    tick: state.tick,
    winnerTeamId: state.objectives.winnerTeamId,
    clock: {
      cycle: state.clock.cycle,
      stepsPerSecond: state.clock.stepsPerSecond,
    },
    weather: {
      snapshot: { ...state.weather.snapshot },
      override: state.weather.override && { ...state.weather.override },
    },
    cardRules: { ...state.cards.rules },
    players: [...state.players.values()].map((player) => ({
      id: player.id,
      label: player.label,
      teamId: player.teamId,
      stamina: player.stamina,
      maximumStamina: player.maximumStamina,
      handCount: player.hand.length,
      points: pointsOf(state.objectives, player.id),
    })),
    cells: [...state.board.cells.values()]
      .map((cell) => ({
        x: cell.x,
        y: cell.y,
        lifeId: cell.lifeId,
        essenceId: cell.essenceId,
        life: cell.life,
        maximumLife: cell.maximumLife,
        reproductionPoints: cell.reproductionPoints,
        playerId: cell.playerId,
        teamId: cell.teamId,
        rotationDegrees: cell.rotationDegrees,
        behaviors: cell.behaviors.map((behavior) => ({ ...behavior })),
        bornAtCycle: cell.bornAtCycle,
      }))
      .sort(
        (left, right) =>
          packIndex(left.x, left.y, width) - packIndex(right.x, right.y, width),
      ),
    spores: [...state.board.spores.entries()]
      .sort(([left], [right]) => left - right)
      .map(([index, { playerId, teamId }]) => ({
        ...unpackIndex(index, width),
        playerId,
        teamId,
      })),
    pickups: [...state.loots.pickups.entries()]
      .sort(([left], [right]) => left - right)
      .map(([index, { kind }]) => ({ ...unpackIndex(index, width), kind })),
    modifiers: [...state.attributes.modifiers.values()].sort(
      (left, right) => left.id - right.id,
    ),
    createdCards: state.cards.created.map(tidyDraft),
  };
}

/**
 * Ce qu'un client a reçu, remis sous la forme du moteur : c'est la lecture
 * que fera le client du jeu. `width` est la largeur de la carte, que le
 * client tient de la configuration de la room.
 */
export function readSchema(schema: MatchSchema, width: number): ReadMatch {
  const players = [...schema.players.entries()]
    .map(([id, player]) => ({ id, player }))
    .sort((left, right) => left.player.rank - right.player.rank);
  const { weather } = schema;
  return {
    tick: schema.tick,
    winnerTeamId: schema.winnerTeamId === "" ? null : schema.winnerTeamId,
    clock: {
      cycle: schema.clock.cycle,
      stepsPerSecond: schema.clock.stepsPerSecond,
    },
    weather: {
      snapshot: {
        cycle: weather.cycle,
        season: weather.season as ReadMatch["weather"]["snapshot"]["season"],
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
    cardRules: { staminaCostsDisabled: schema.cardRules.staminaCostsDisabled },
    players: players.map(({ id, player }) => ({
      id,
      label: player.label,
      teamId: player.teamId,
      stamina: player.stamina,
      maximumStamina: player.maximumStamina,
      handCount: player.handCount,
      points: player.points,
    })),
    cells: [...schema.cells.entries()]
      .map(([key, cell]) => ({ index: Number(key), cell }))
      .sort((left, right) => left.index - right.index)
      .map(({ index, cell }) => {
        // Le rang neutre ne désigne aucun joueur : la cellule n'est à personne.
        const owner =
          cell.owner === NEUTRAL_OWNER_RANK
            ? { id: NEUTRAL_PLAYER_ID, player: { teamId: NEUTRAL_TEAM_ID } }
            : players[cell.owner]!;
        return {
          ...unpackIndex(index, width),
          lifeId: lifeIdOf(cell.sequence),
          essenceId: cell.essenceId,
          life: cell.life,
          maximumLife: cell.maximumLife,
          reproductionPoints: cell.reproductionPoints,
          playerId: owner.id,
          teamId: owner.player.teamId,
          rotationDegrees: cell.rotationDegrees,
          behaviors: decodeBehaviorInstances(cell.behaviors),
          bornAtCycle: cell.bornAtCycle,
        };
      }),
    spores: [...schema.spores.entries()]
      .map(([key, spore]) => ({ index: Number(key), spore }))
      .sort((left, right) => left.index - right.index)
      .map(({ index, spore }) => {
        const owner =
          spore.owner === NEUTRAL_OWNER_RANK
            ? { id: NEUTRAL_PLAYER_ID, player: { teamId: NEUTRAL_TEAM_ID } }
            : players[spore.owner]!;
        return {
          ...unpackIndex(index, width),
          playerId: owner.id,
          teamId: owner.player.teamId,
        };
      }),
    pickups: [...schema.pickups.entries()]
      .map(([key, { kind }]) => ({ index: Number(key), kind }))
      .sort((left, right) => left.index - right.index)
      .map(({ index, kind }) => ({
        ...unpackIndex(index, width),
        kind: PICKUP_KINDS[kind],
      })),
    modifiers: [...schema.modifiers.entries()]
      .map(([key, modifier]): ActiveModifierEntry => ({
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
      }))
      .sort((left, right) => left.id - right.id),
    createdCards: [...schema.createdCards].map((card) =>
      tidyDraft({
        id: card.id,
        label: card.label,
        cells: [...card.cells].map((cell) => ({
          x: cell.x,
          y: cell.y,
          familyId:
            cell.familyId as CustomCardDraft["cells"][number]["familyId"],
          essenceId: cell.essenceId,
          powerIds: [
            ...cell.powerIds,
          ] as CustomCardDraft["cells"][number]["powerIds"],
        })),
      }),
    ),
  };
}
