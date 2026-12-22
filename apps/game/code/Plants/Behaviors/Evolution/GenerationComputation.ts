import { birthShapeBehaviorId } from "@/shared/contracts/BirthShape";
import {
  forEachMooreNeighborIndex,
  isInBounds,
  packIndex,
  rotateOffset,
  unpackIndex,
  type CellIndex,
  type GridBounds,
} from "@/shared/contracts/Grid";
import type { BehaviorCatalog } from "../../Resources/BehaviorCatalog.resource";
import type { EssenceCatalog } from "../../Resources/EssenceCatalog.resource";
import type {
  BehaviorDefinition,
  LifeLikeBehaviorDefinition,
  PatternBirthBehaviorDefinition,
} from "@/shared/contracts/Behavior";
import {
  DEFAULT_EVOLUTION_RULES,
  type EssenceGeneration,
  type EvolutionBirth,
  type EvolutionCellSnapshot,
  type EvolutionRules,
  type EvolutionSnapshot,
} from "./EvolutionTypes";
import { nextSequenceOffset } from "./RelativeSequence";

/**
 * Première étape du pas : ce que chaque essence propose (naissances, morts),
 * famille par famille et équipe par équipe, sans arbitrage entre elles.
 */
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
          behaviors,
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
  /** Catalogue où lire la configuration des comportements des cellules. */
  readonly behaviors: BehaviorCatalog;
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
      return evaluateRelativeSequence(input);
    default:
      return { births: [], deaths: [] };
  }
}

function evaluateLifeLike(
  definition: LifeLikeBehaviorDefinition,
  input: EvaluationInput,
): EvolutionProposal {
  const candidates = new Set<CellIndex>();
  for (const index of input.familyIndices) {
    candidates.add(index);
    forEachMooreNeighborIndex(index, input.bounds, (neighbor) =>
      candidates.add(neighbor),
    );
  }
  const births: EvolutionBirth[] = [];
  const deaths: CellIndex[] = [];
  for (const index of [...candidates].sort((a, b) => a - b)) {
    const parents: CellIndex[] = [];
    forEachMooreNeighborIndex(index, input.bounds, (neighbor) => {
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
  definition: PatternBirthBehaviorDefinition,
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

function evaluateRelativeSequence(input: EvaluationInput): EvolutionProposal {
  const births: EvolutionBirth[] = [];
  for (const source of input.sources) {
    const offset = nextSequenceOffset(source.behaviors, input.behaviors);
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
