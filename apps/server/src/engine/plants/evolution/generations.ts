import { birthShapeBehaviorId } from "@/shared/content/birthShapes";
import {
  oppositeOffset,
  type CellIndex,
  type MapGrid,
} from "@/shared/content/map/grid";
import type { BehaviorCatalog } from "@/shared/content/catalogs/BehaviorCatalog";
import type { EssenceCatalog } from "@/shared/content/catalogs/EssenceCatalog";
import type {
  BehaviorDefinition,
  LifeLikeBehaviorDefinition,
  PatternBirthBehaviorDefinition,
} from "@/shared/content/behaviors";
import type { PlayerId } from "@/shared/content/players";
import {
  DEFAULT_EVOLUTION_RULES,
  type EssenceGeneration,
  type EvolutionBirth,
  type EvolutionCellSnapshot,
  type EvolutionRules,
  type EvolutionSnapshot,
  type EvolutionWaypoint,
} from "./types";
import { nextSequenceOffset } from "./relativeSequence";
import { proposeRunnerBirth } from "./waypointRun";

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
          grid: snapshot.grid,
          occupied,
          familyIndices,
          sourceIndices,
          sources,
          behaviors,
          cycle: snapshot.cycle,
          waypoints: snapshot.waypoints,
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
  readonly grid: MapGrid;
  readonly occupied: ReadonlySet<CellIndex>;
  readonly familyIndices: ReadonlySet<CellIndex>;
  readonly sourceIndices: ReadonlySet<CellIndex>;
  readonly sources: ReadonlyArray<EvolutionCellSnapshot>;
  /** Catalogue où lire la configuration des comportements des cellules. */
  readonly behaviors: BehaviorCatalog;
  readonly cycle: number;
  readonly waypoints: ReadonlyMap<PlayerId, Readonly<EvolutionWaypoint>>;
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
    case "evolution.waypoint-run":
      return evaluateWaypointRun(input);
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
    input.grid.forEachNeighborIndex(index, (neighbor) =>
      candidates.add(neighbor),
    );
  }
  const births: EvolutionBirth[] = [];
  const deaths: CellIndex[] = [];
  for (const index of [...candidates].sort((a, b) => a - b)) {
    const parents: CellIndex[] = [];
    input.grid.forEachNeighborIndex(index, (neighbor) => {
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
  const { grid } = input;
  const candidates = new Map<CellIndex, Set<number>>();
  for (const parentIndex of [...parentPool].sort((a, b) => a - b)) {
    const parent = grid.positionOf(parentIndex);
    const rotation = rotations.get(parentIndex) ?? 0;
    for (const offset of definition.offsets) {
      // La case à naître est celle d'où ce décalage mène au parent.
      const { x, y } = grid.translate(
        parent,
        oppositeOffset(grid.rotateOffset(offset, rotation)),
      );
      if (!grid.contains(x, y)) continue;
      const index = grid.indexOf(x, y);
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
    const center = grid.positionOf(index);
    for (const rotation of candidateRotations) {
      const parents: CellIndex[] = [];
      const complete = definition.offsets.every((offset) => {
        const parent = grid.translate(
          center,
          grid.rotateOffset(offset, rotation),
        );
        const parentIndex = grid.indexOf(parent.x, parent.y);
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
    const { grid } = input;
    const { x, y } = grid.translate(
      grid.positionOf(source.index),
      grid.rotateOffset(offset, source.rotationDegrees),
    );
    if (!grid.contains(x, y)) continue;
    const index = grid.indexOf(x, y);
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

/** Chaque tête de course propose sa naissance ; les autres cellules, rien. */
function evaluateWaypointRun(input: EvaluationInput): EvolutionProposal {
  const births: EvolutionBirth[] = [];
  for (const source of input.sources) {
    const birth = proposeRunnerBirth(source, {
      grid: input.grid,
      cycle: input.cycle,
      occupied: input.occupied,
      allies: input.sourceIndices,
      waypoints: input.waypoints,
      behaviors: input.behaviors,
    });
    if (birth) births.push(birth);
  }
  return { births, deaths: [] };
}
