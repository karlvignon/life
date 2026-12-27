import type { ActiveModifierEntry } from "@/shared/content/activeModifiers";
import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import { pointsOf } from "@/server/src/engine/objectives/objectives";
import type { MatchState } from "@/server/src/engine/types";
import { ModifierStoreResource } from "@/client/code/Attributes/main";
import {
  CardHandComponentType,
  CardRulesResource,
  CreatedCardsResource,
} from "@/client/code/Cards/main";
import {
  type CellRecord,
  GridPositionComponentType,
  LifeIdentityComponentType,
  LivingCellTag,
  OwnershipComponentType,
  ReproductionComponentType,
  RotationComponentType,
  VitalityComponentType,
} from "@/client/code/Core/Contracts/Cell.contract";
import {
  PlayerIdentityComponentType,
  StaminaComponentType,
} from "@/client/code/Core/Contracts/Player.contract";
import { SimulationStepResource } from "@/client/code/Core/Contracts/Simulation.contract";
import { WeatherSnapshotResource } from "@/client/code/Core/Contracts/Weather.contract";
import type { World } from "@/client/code/Core/ECS/World";
import { SimulationSpeedResource } from "@/client/code/Core/Runtime/RuntimeResources";
import { PickupsResource, type PickupRecord } from "@/client/code/Loots/main";
import { SporesResource, type SporeRecord } from "@/client/code/Map/main";
import type { SessionState } from "@/client/code/Net/main";
import { ObjectivesResource } from "@/client/code/Objectives/main";
import {
  BehaviorSetComponentType,
  EssenceRefComponentType,
  LifecycleStateComponentType,
} from "@/client/code/Plants/main";
import { WeatherOverrideResource } from "@/client/code/Weather/main";

/**
 * Une partie sous une forme qui se compare d'un bout à l'autre : ce que le
 * moteur tient, et ce que le monde d'un client en a refait. Cellules, spores
 * et modificateurs sont triés : leur ordre de parcours dépend de l'histoire
 * de chaque côté, pas leur contenu.
 */
export interface ComparableGame {
  readonly clock: SessionState["clock"];
  readonly weather: SessionState["weather"];
  readonly cardRules: SessionState["cards"]["rules"];
  /** Stamina de chaque joueur. */
  readonly stamina: Readonly<Record<string, number>>;
  /** Points de chaque joueur. */
  readonly points: Readonly<Record<string, number>>;
  /** Équipe gagnante ; null tant que la partie se joue. */
  readonly winnerTeamId: string | null;
  /** Main de chaque joueur. */
  readonly hands: Readonly<Record<string, ReadonlyArray<string>>>;
  readonly cells: ReadonlyArray<CellRecord>;
  readonly spores: ReadonlyArray<SporeRecord>;
  readonly pickups: ReadonlyArray<PickupRecord>;
  readonly modifiers: ReadonlyArray<ActiveModifierEntry>;
  readonly createdCards: ReadonlyArray<CustomCardDraft>;
}

/** Sans les champs absents ni les objets gelés : seules les données comptent. */
const plain = <TValue>(value: TValue): TValue =>
  JSON.parse(JSON.stringify(value)) as TValue;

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

const byPosition = (
  left: { readonly x: number; readonly y: number },
  right: { readonly x: number; readonly y: number },
) => left.y - right.y || left.x - right.x;

/** Ce que le monde d'un client montre de la partie. */
export function worldStateOf(world: World): ComparableGame {
  const { resources } = world;
  return plain({
    clock: {
      cycle: resources.get(SimulationStepResource).cycle,
      stepsPerSecond: resources.get(SimulationSpeedResource).stepsPerSecond,
    },
    weather: {
      snapshot: resources.get(WeatherSnapshotResource),
      override: resources.get(WeatherOverrideResource).value,
    },
    cardRules: { ...resources.get(CardRulesResource) },
    stamina: Object.fromEntries(
      [...world.query(PlayerIdentityComponentType, StaminaComponentType)].map(
        ([, { playerId }, stamina]) => [playerId, stamina.current],
      ),
    ),
    // Un joueur absent de la table n'a aucun point, comme chez le moteur.
    points: Object.fromEntries(
      [...world.query(PlayerIdentityComponentType)].map(([, { playerId }]) => [
        playerId,
        resources.get(ObjectivesResource).points.get(playerId) ?? 0,
      ]),
    ),
    winnerTeamId: resources.get(ObjectivesResource).winnerTeamId,
    hands: Object.fromEntries(
      [...world.query(PlayerIdentityComponentType, CardHandComponentType)].map(
        ([, { playerId }, hand]) => [playerId, hand.cardIds],
      ),
    ),
    cells: cellsOf(world).sort(byPosition),
    spores: [...resources.get(SporesResource).byIndex.values()].sort(
      byPosition,
    ),
    pickups: [...resources.get(PickupsResource).byIndex.values()].sort(
      byPosition,
    ),
    modifiers: [...resources.get(ModifierStoreResource).snapshot()].sort(
      (a, b) => a.id - b.id,
    ),
    createdCards: resources.get(CreatedCardsResource).map(tidyDraft),
  });
}

/** Chaque cellule vivante du monde, dans son état complet. */
function cellsOf(world: World): CellRecord[] {
  const cells: CellRecord[] = [];
  for (const [entity, , { x, y }] of world.query(
    LivingCellTag,
    GridPositionComponentType,
  )) {
    const vitality = world.requireComponent(entity, VitalityComponentType);
    const ownership = world.requireComponent(entity, OwnershipComponentType);
    cells.push({
      x,
      y,
      lifeId: world.requireComponent(entity, LifeIdentityComponentType).lifeId,
      essenceId: world.requireComponent(entity, EssenceRefComponentType)
        .essenceId,
      life: vitality.life,
      maximumLife: vitality.maximumLife,
      reproductionPoints: world.requireComponent(
        entity,
        ReproductionComponentType,
      ).points,
      playerId: ownership.playerId,
      teamId: ownership.teamId,
      rotationDegrees: world.requireComponent(entity, RotationComponentType)
        .degrees,
      behaviors: world.requireComponent(entity, BehaviorSetComponentType)
        .behaviors,
      bornAtCycle: world.requireComponent(entity, LifecycleStateComponentType)
        .bornAtCycle,
    });
  }
  return cells;
}

/** Ce que le moteur tient de la partie, sous la même forme. */
export function matchStateOf(state: MatchState): ComparableGame {
  const players = [...state.players.values()];
  return plain({
    clock: {
      cycle: state.clock.cycle,
      stepsPerSecond: state.clock.stepsPerSecond,
    },
    weather: {
      snapshot: state.weather.snapshot,
      override: state.weather.override,
    },
    cardRules: state.cards.rules,
    stamina: Object.fromEntries(
      players.map(({ id, stamina }) => [id, stamina]),
    ),
    points: Object.fromEntries(
      players.map(({ id }) => [id, pointsOf(state.objectives, id)]),
    ),
    winnerTeamId: state.objectives.winnerTeamId,
    hands: Object.fromEntries(players.map(({ id, hand }) => [id, hand])),
    cells: [...state.board.cells.values()]
      .map((cell): CellRecord => ({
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
        behaviors: cell.behaviors,
        bornAtCycle: cell.bornAtCycle,
      }))
      .sort(byPosition),
    spores: [...state.board.spores.entries()]
      .map(([index, { playerId, teamId }]): SporeRecord => ({
        x: index % state.board.width,
        y: Math.floor(index / state.board.width),
        playerId,
        teamId,
      }))
      .sort(byPosition),
    pickups: [...state.loots.pickups.entries()]
      .map(([index, { kind }]): PickupRecord => ({
        x: index % state.board.width,
        y: Math.floor(index / state.board.width),
        kind,
      }))
      .sort(byPosition),
    modifiers: [...state.attributes.modifiers.values()].sort(
      (a, b) => a.id - b.id,
    ),
    createdCards: state.cards.created.map(tidyDraft),
  });
}
