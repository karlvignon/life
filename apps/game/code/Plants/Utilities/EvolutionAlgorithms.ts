import {
  birthShapeBehaviorId,
  defaultBirthShapeOf,
  type BirthShapeId,
} from "@/shared/contracts/BirthShape";
import type { EssenceId } from "@/shared/contracts/Essence";
import {
  isInBounds,
  packIndex,
  unpackIndex,
  type CellIndex,
  type CellOffset,
  type GridBounds,
} from "@/shared/contracts/Grid";
import type { PlayerId } from "@/shared/contracts/Player";
import type { TeamId } from "@/shared/contracts/Team";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { BehaviorInstance } from "../Components/BehaviorSet.component";
import type { BehaviorDefinition } from "../Definitions/BehaviorDefinition";
import type { BehaviorCatalog } from "../Resources/BehaviorCatalog.resource";
import type { EssenceCatalog } from "../Resources/EssenceCatalog.resource";

export interface EvolutionCellSnapshot {
  readonly entityId: EntityId;
  readonly index: CellIndex;
  readonly essenceId: EssenceId;
  readonly reproductionPoints: number;
  readonly playerId: PlayerId;
  readonly teamId: TeamId;
  readonly rotationDegrees: number;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
}

export interface EvolutionBirth {
  readonly index: CellIndex;
  readonly parentIndices: ReadonlyArray<CellIndex>;
  readonly rotationDegrees: number;
}

export interface EssenceGeneration {
  readonly essenceId: EssenceId;
  readonly teamId: TeamId;
  readonly inputIndices: ReadonlySet<CellIndex>;
  readonly outputIndices: ReadonlySet<CellIndex>;
  readonly births: ReadonlyArray<EvolutionBirth>;
}

export interface AcceptedBirth extends EvolutionBirth {
  readonly essenceId: EssenceId;
  readonly teamId: TeamId;
  readonly playerId: PlayerId;
  readonly parentContributions: ReadonlyArray<{
    readonly index: CellIndex;
    readonly paidPoints: number;
  }>;
}

export interface BirthCompetitionResult {
  readonly acceptedBirths: ReadonlyMap<CellIndex, AcceptedBirth>;
  readonly reproductionCosts: ReadonlyMap<CellIndex, number>;
  readonly remainingReproduction: ReadonlyMap<CellIndex, number>;
}

export interface EvolutionSnapshot {
  readonly bounds: GridBounds;
  readonly cycle: number;
  readonly cells: ReadonlyArray<EvolutionCellSnapshot>;
}

/** Règles propres à la partie en cours, lues au moment du calcul. */
export interface EvolutionRules {
  /** Forme de naissance de la famille, ou undefined si elle n'en suit aucune. */
  birthShapeOf(familyId: string): BirthShapeId | undefined;
}

export const DEFAULT_EVOLUTION_RULES: EvolutionRules = Object.freeze({
  birthShapeOf: defaultBirthShapeOf,
});

export function computeEvolutionGenerations(
  snapshot: EvolutionSnapshot,
  essences: EssenceCatalog,
  behaviors: BehaviorCatalog,
  rules: EvolutionRules = DEFAULT_EVOLUTION_RULES,
): ReadonlyArray<EssenceGeneration> {
  const cells = [...snapshot.cells].sort(
    (left, right) => left.index - right.index,
  );
  const occupied = new Set(cells.map(({ index }) => index));
  const catalogRank = new Map(
    essences.values().map((definition, index) => [definition.id, index]),
  );
  const groups = new Map<string, EvolutionCellSnapshot[]>();
  for (const cell of cells) {
    const definition = essences.get(cell.essenceId);
    const key = `${definition.familyId}\u0000${cell.teamId}`;
    const group = groups.get(key) ?? [];
    group.push(cell);
    groups.set(key, group);
  }

  const generations: EssenceGeneration[] = [];
  for (const group of groups.values()) {
    const familyIndices = new Set(group.map(({ index }) => index));
    const familyEssences = [...new Set(group.map(({ essenceId }) => essenceId))]
      .map((id) => essences.get(id))
      .sort(
        (left, right) =>
          left.priority - right.priority ||
          (catalogRank.get(left.id) ?? Number.MAX_SAFE_INTEGER) -
            (catalogRank.get(right.id) ?? Number.MAX_SAFE_INTEGER),
      );

    for (const essence of familyEssences) {
      const sources = group.filter(({ essenceId }) => essenceId === essence.id);
      const sourceIndices = new Set(sources.map(({ index }) => index));
      const survivors = new Set(sourceIndices);
      const births: EvolutionBirth[] = [];
      for (const behaviorId of essence.evolutionBehaviorIds) {
        const definition = resolveFamilyBirth(
          behaviors.get(behaviorId),
          essence.familyId,
          behaviors,
          rules,
        );
        if (!definition) continue;
        const proposal = evaluateEvolutionBehavior(definition, {
          bounds: snapshot.bounds,
          occupied,
          familyIndices,
          sourceIndices,
          sources,
        });
        for (const death of proposal.deaths) survivors.delete(death);
        for (const birth of proposal.births) {
          if (!occupied.has(birth.index)) births.push(birth);
        }
      }
      for (const birth of births) survivors.add(birth.index);
      generations.push({
        essenceId: essence.id,
        teamId: group[0].teamId,
        inputIndices: sourceIndices,
        outputIndices: survivors,
        births: Object.freeze(births),
      });
    }
  }
  return Object.freeze(generations);
}

/**
 * Remplace `evolution.family-birth` par la règle de la forme attribuée à la
 * famille ; null quand la famille n'en suit aucune.
 */
function resolveFamilyBirth(
  definition: Readonly<BehaviorDefinition>,
  familyId: string,
  behaviors: BehaviorCatalog,
  rules: EvolutionRules,
): Readonly<BehaviorDefinition> | null {
  if (definition.kind !== "evolution.family-birth") return definition;
  const shapeId = rules.birthShapeOf(familyId);
  return shapeId ? behaviors.get(birthShapeBehaviorId(shapeId)) : null;
}

interface EvaluationInput {
  readonly bounds: GridBounds;
  readonly occupied: ReadonlySet<CellIndex>;
  readonly familyIndices: ReadonlySet<CellIndex>;
  readonly sourceIndices: ReadonlySet<CellIndex>;
  readonly sources: ReadonlyArray<EvolutionCellSnapshot>;
}

interface EvolutionProposal {
  readonly births: EvolutionBirth[];
  readonly deaths: CellIndex[];
}

export function evaluateEvolutionBehavior(
  definition: Readonly<BehaviorDefinition>,
  input: EvaluationInput,
): EvolutionProposal {
  switch (definition.kind) {
    case "evolution.life-like":
      return evaluateLifeLike(definition, input);
    case "evolution.pattern-birth":
      return evaluatePatternBirth(definition, input);
    case "evolution.relative-sequence":
      return evaluateRelativeSequence(definition.stateBehaviorId, input);
    default:
      return { births: [], deaths: [] };
  }
}

function evaluateLifeLike(
  definition: Extract<BehaviorDefinition, { kind: "evolution.life-like" }>,
  input: EvaluationInput,
): EvolutionProposal {
  const candidates = new Set<CellIndex>();
  for (const index of input.familyIndices) {
    candidates.add(index);
    forEachMooreNeighbor(index, input.bounds, (neighbor) =>
      candidates.add(neighbor),
    );
  }
  const births: EvolutionBirth[] = [];
  const deaths: CellIndex[] = [];
  for (const index of [...candidates].sort((a, b) => a - b)) {
    const parents: CellIndex[] = [];
    forEachMooreNeighbor(index, input.bounds, (neighbor) => {
      if (input.familyIndices.has(neighbor)) parents.push(neighbor);
    });
    if (input.familyIndices.has(index)) {
      if (
        input.sourceIndices.has(index) &&
        !definition.survivalNeighborCounts.includes(parents.length)
      )
        deaths.push(index);
    } else if (definition.birthNeighborCounts.includes(parents.length)) {
      births.push({ index, parentIndices: parents, rotationDegrees: 0 });
    }
  }
  return { births, deaths };
}

function evaluatePatternBirth(
  definition: Extract<BehaviorDefinition, { kind: "evolution.pattern-birth" }>,
  input: EvaluationInput,
): EvolutionProposal {
  const parentPool =
    definition.parentScope === "essence"
      ? input.sourceIndices
      : input.familyIndices;
  const rotations = new Map(
    input.sources.map((cell) => [cell.index, cell.rotationDegrees]),
  );
  const candidates = new Map<CellIndex, Set<number>>();
  for (const parentIndex of [...parentPool].sort((a, b) => a - b)) {
    const parent = unpackIndex(parentIndex, input.bounds.width);
    const rotation = rotations.get(parentIndex) ?? 0;
    for (const offset of definition.offsets) {
      const rotated = rotateOffset(offset, rotation);
      const x = parent.x - rotated.x;
      const y = parent.y - rotated.y;
      if (!isInBounds(x, y, input.bounds)) continue;
      const index = packIndex(x, y, input.bounds.width);
      const values = candidates.get(index) ?? new Set<number>();
      values.add(rotation);
      candidates.set(index, values);
    }
  }
  const births: EvolutionBirth[] = [];
  for (const [index, candidateRotations] of [...candidates].sort(
    ([a], [b]) => a - b,
  )) {
    if (input.occupied.has(index)) continue;
    const center = unpackIndex(index, input.bounds.width);
    for (const rotation of candidateRotations) {
      const parents: CellIndex[] = [];
      const complete = definition.offsets.every((offset) => {
        const rotated = rotateOffset(offset, rotation);
        const parentIndex = packIndex(
          center.x + rotated.x,
          center.y + rotated.y,
          input.bounds.width,
        );
        parents.push(parentIndex);
        return (
          parentPool.has(parentIndex) &&
          (rotations.get(parentIndex) ?? 0) === rotation
        );
      });
      if (complete) {
        births.push({
          index,
          parentIndices: parents,
          rotationDegrees: rotation,
        });
        break;
      }
    }
  }
  return { births, deaths: [] };
}

function evaluateRelativeSequence(
  stateBehaviorId: string,
  input: EvaluationInput,
): EvolutionProposal {
  const births: EvolutionBirth[] = [];
  for (const source of input.sources) {
    const behavior = source.behaviors.find(
      (item) => item.behaviorId === stateBehaviorId,
    );
    const offsets = behavior?.state?.offsets;
    const cursorValue = behavior?.state?.cursor ?? 0;
    const cursor = typeof cursorValue === "number" ? cursorValue : Number.NaN;
    if (!Array.isArray(offsets) || !Number.isSafeInteger(cursor)) continue;
    const offset = offsets[cursor % offsets.length] as CellOffset | undefined;
    if (!offset) continue;
    const rotated = rotateOffset(offset, source.rotationDegrees);
    const parent = unpackIndex(source.index, input.bounds.width);
    const x = parent.x + rotated.x;
    const y = parent.y + rotated.y;
    if (!isInBounds(x, y, input.bounds)) continue;
    const index = packIndex(x, y, input.bounds.width);
    if (!input.occupied.has(index)) {
      births.push({
        index,
        parentIndices: [source.index],
        rotationDegrees: source.rotationDegrees,
      });
    }
  }
  return { births, deaths: [] };
}

export function resolveBirthCompetition(
  generations: ReadonlyArray<EssenceGeneration>,
  cells: ReadonlyArray<EvolutionCellSnapshot>,
  cycle: number,
  essences: EssenceCatalog,
): BirthCompetitionResult {
  const remaining = new Map(
    cells.map((cell) => [cell.index, cell.reproductionPoints]),
  );
  const byIndex = new Map(cells.map((cell) => [cell.index, cell]));
  const claims = new Map<
    CellIndex,
    Array<{ generation: EssenceGeneration; birth: EvolutionBirth }>
  >();
  for (const generation of generations) {
    for (const birth of generation.births) {
      const values = claims.get(birth.index) ?? [];
      values.push({ generation, birth });
      claims.set(birth.index, values);
    }
  }
  const accepted = new Map<CellIndex, AcceptedBirth>();
  const costs = new Map<CellIndex, number>();
  for (const birthIndex of [...claims.keys()].sort((a, b) => a - b)) {
    const payableByTeam = new Map<
      TeamId,
      { generation: EssenceGeneration; birth: EvolutionBirth }
    >();
    for (const claim of claims.get(birthIndex)!) {
      if (payableByTeam.has(claim.generation.teamId)) continue;
      const cost = essences.get(claim.generation.essenceId).reproductionCost;
      const parents = [...new Set(claim.birth.parentIndices)];
      if (
        parents.length > 0 &&
        parents.every(
          (index) =>
            byIndex.get(index)?.teamId === claim.generation.teamId &&
            (remaining.get(index) ?? -Infinity) >= cost,
        )
      )
        payableByTeam.set(claim.generation.teamId, claim);
    }
    const ranked = [...payableByTeam.values()]
      .map((claim) => ({
        claim,
        strength: claimStrength(claim.birth.parentIndices, remaining),
      }))
      .sort((left, right) => compareStrength(right.strength, left.strength));
    if (
      ranked.length === 0 ||
      (ranked[1] &&
        compareStrength(ranked[0].strength, ranked[1].strength) === 0)
    )
      continue;
    const winner = ranked[0].claim;
    const parents = [...new Set(winner.birth.parentIndices)];
    const playerId = selectPlayer(
      parents,
      byIndex,
      remaining,
      cycle,
      birthIndex,
    );
    if (!playerId) continue;
    const cost = essences.get(winner.generation.essenceId).reproductionCost;
    for (const index of parents) {
      remaining.set(index, remaining.get(index)! - cost);
      costs.set(index, (costs.get(index) ?? 0) + cost);
    }
    accepted.set(birthIndex, {
      ...winner.birth,
      essenceId: winner.generation.essenceId,
      teamId: winner.generation.teamId,
      playerId,
      parentContributions: parents.map((index) => ({
        index,
        paidPoints: cost,
      })),
    });
  }
  return {
    acceptedBirths: accepted,
    reproductionCosts: costs,
    remainingReproduction: remaining,
  };
}

function claimStrength(
  indices: ReadonlyArray<CellIndex>,
  remaining: ReadonlyMap<CellIndex, number>,
) {
  const parents = [...new Set(indices)];
  return {
    parentCount: parents.length,
    reproduction: parents.reduce(
      (sum, index) => sum + (remaining.get(index) ?? 0),
      0,
    ),
  };
}

function compareStrength(
  left: { parentCount: number; reproduction: number },
  right: { parentCount: number; reproduction: number },
): number {
  return (
    left.parentCount - right.parentCount ||
    left.reproduction - right.reproduction
  );
}

function selectPlayer(
  parents: ReadonlyArray<CellIndex>,
  cells: ReadonlyMap<CellIndex, EvolutionCellSnapshot>,
  remaining: ReadonlyMap<CellIndex, number>,
  cycle: number,
  birthIndex: number,
): PlayerId | null {
  const scores = new Map<
    PlayerId,
    { parentCount: number; reproduction: number }
  >();
  for (const index of parents) {
    const playerId = cells.get(index)?.playerId;
    if (!playerId) return null;
    const score = scores.get(playerId) ?? { parentCount: 0, reproduction: 0 };
    score.parentCount++;
    score.reproduction += remaining.get(index) ?? 0;
    scores.set(playerId, score);
  }
  const ranked = [...scores]
    .sort(([left], [right]) => left.localeCompare(right))
    .sort(([, left], [, right]) => compareStrength(right, left));
  if (ranked.length === 0) return null;
  const best = ranked[0][1];
  const tied = ranked.filter(([, score]) => compareStrength(score, best) === 0);
  return tied[(cycle + birthIndex) % tied.length][0];
}

export function mergeGenerations(
  cells: ReadonlyArray<EvolutionCellSnapshot>,
  generations: ReadonlyArray<EssenceGeneration>,
  births: ReadonlyMap<CellIndex, AcceptedBirth>,
): ReadonlyMap<CellIndex, EssenceId> {
  const outputs = new Map<string, ReadonlySet<CellIndex>>();
  for (const generation of generations) {
    outputs.set(
      `${generation.essenceId}\u0000${generation.teamId}`,
      generation.outputIndices,
    );
  }
  const next = new Map<CellIndex, EssenceId>();
  for (const cell of cells) {
    if (outputs.get(`${cell.essenceId}\u0000${cell.teamId}`)?.has(cell.index)) {
      next.set(cell.index, cell.essenceId);
    }
  }
  for (const [index, birth] of births)
    if (!next.has(index)) next.set(index, birth.essenceId);
  return next;
}

export function inheritBehaviorSet(
  parents: ReadonlyArray<Readonly<{ index: CellIndex; paidPoints: number }>>,
  cells: ReadonlyMap<CellIndex, EvolutionCellSnapshot>,
  cycle: number,
  birthIndex: CellIndex,
): ReadonlyArray<Readonly<BehaviorInstance>> {
  if (parents.length === 0) return Object.freeze([]);
  const highest = Math.max(...parents.map(({ paidPoints }) => paidPoints));
  const tied = parents
    .filter(({ paidPoints }) => paidPoints === highest)
    .sort((a, b) => a.index - b.index);
  const selected = tied[(cycle + birthIndex) % tied.length];
  const parent = cells.get(selected.index);
  if (!parent) return Object.freeze([]);
  return inheritBehaviorInstances(parent.behaviors);
}

/**
 * Transmet les behaviors héritables d'un parent : le budget d'héritage est
 * décrémenté (sauf budget infini) et les curseurs de séquence avancent.
 */
export function inheritBehaviorInstances(
  behaviors: ReadonlyArray<Readonly<BehaviorInstance>>,
): ReadonlyArray<Readonly<BehaviorInstance>> {
  return Object.freeze(
    behaviors.flatMap((behavior) => {
      if (behavior.inheritanceRemaining === 0) return [];
      const cursor = behavior.state?.cursor;
      const offsets = behavior.state?.offsets;
      const inheritedState =
        typeof cursor === "number" &&
        Array.isArray(offsets) &&
        offsets.length > 0
          ? { ...behavior.state, cursor: (cursor + 1) % offsets.length }
          : behavior.state && { ...behavior.state };
      return [
        Object.freeze({
          ...behavior,
          inheritanceRemaining:
            behavior.inheritanceRemaining === -1
              ? -1
              : behavior.inheritanceRemaining - 1,
          state: inheritedState && Object.freeze(inheritedState),
        }),
      ];
    }),
  );
}

function rotateOffset(
  offset: Readonly<CellOffset>,
  degrees: number,
): CellOffset {
  switch (((degrees % 360) + 360) % 360) {
    case 90:
      return { x: -offset.y, y: offset.x };
    case 180:
      return { x: -offset.x, y: -offset.y };
    case 270:
      return { x: offset.y, y: -offset.x };
    default:
      return { x: offset.x, y: offset.y };
  }
}

function forEachMooreNeighbor(
  index: CellIndex,
  bounds: GridBounds,
  visit: (index: CellIndex) => void,
): void {
  const center = unpackIndex(index, bounds.width);
  for (let y = center.y - 1; y <= center.y + 1; y++) {
    for (let x = center.x - 1; x <= center.x + 1; x++) {
      if ((x !== center.x || y !== center.y) && isInBounds(x, y, bounds)) {
        visit(packIndex(x, y, bounds.width));
      }
    }
  }
}
