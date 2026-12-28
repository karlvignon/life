import { birthShapeBehaviorId } from "@/shared/content/birthShapes";
import {
  oppositeOffset,
  type CellIndex,
  type CellOffset,
  type MapGrid,
} from "@/shared/content/map/grid";
import type { BehaviorCatalog } from "@/shared/content/catalogs/BehaviorCatalog";
import type { EssenceCatalog } from "@/shared/content/catalogs/EssenceCatalog";
import type {
  BehaviorDefinition,
  BloomEvolutionDefinition,
  LifeLikeBehaviorDefinition,
  PatternBirthBehaviorDefinition,
  SaplingEvolutionDefinition,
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
import { drawFreeTile } from "./adjacentTile";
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
    case "evolution.sapling":
      return evaluateSapling(definition, input);
    case "evolution.bloom":
      return evaluateBloom(definition, input);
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
      births.push({ index, parentIndices: parents });
    }
  }
  return { births, deaths };
}

function parentPoolOf(
  { parentScope }: PatternBirthBehaviorDefinition,
  { sourceIndices, familyIndices }: EvaluationInput,
): ReadonlySet<CellIndex> {
  return parentScope === "essence" ? sourceIndices : familyIndices;
}

/**
 * Motif qui vaut dans tous les sens de la grille. Chaque sens complet autour
 * d'une case est une proposition : si les parents de l'un ne peuvent pas
 * payer, ceux d'un autre le peuvent peut-être.
 */
function evaluatePatternBirth(
  definition: PatternBirthBehaviorDefinition,
  input: EvaluationInput,
): EvolutionProposal {
  const { grid, occupied } = input;
  const parentPool = parentPoolOf(definition, input);
  const turned = distinctTurns(grid, definition.offsets);

  const candidates = new Set<CellIndex>();
  for (const parentIndex of parentPool) {
    const parent = grid.positionOf(parentIndex);
    for (const offsets of turned) {
      // Un motif complet a un parent sur chaque décalage : le premier suffit
      // à trouver la case à naître.
      const { x, y } = grid.translate(parent, oppositeOffset(offsets[0]!));
      if (grid.contains(x, y)) candidates.add(grid.indexOf(x, y));
    }
  }

  const births: EvolutionBirth[] = [];
  for (const index of [...candidates].sort((a, b) => a - b)) {
    if (occupied.has(index)) continue;
    const center = grid.positionOf(index);
    for (const offsets of turned) {
      const parents = offsets.map((offset) => grid.translate(center, offset));
      if (!parents.every(({ x, y }) => grid.contains(x, y))) continue;
      const parentIndices = parents.map(({ x, y }) => grid.indexOf(x, y));
      if (!parentIndices.every((parent) => parentPool.has(parent))) continue;
      births.push({ index, parentIndices });
    }
  }
  return { births, deaths: [] };
}

/** Le motif dans chaque sens de la grille, sans ceux qui reviennent au même. */
function distinctTurns(
  grid: MapGrid,
  offsets: ReadonlyArray<Readonly<CellOffset>>,
): ReadonlyArray<ReadonlyArray<CellOffset>> {
  const turns = new Map<string, ReadonlyArray<CellOffset>>();
  for (const rotation of grid.rotations) {
    const turned = offsets.map((offset) => grid.rotateOffset(offset, rotation));
    const key = turned
      .map(({ x, y }) => `${x},${y}`)
      .sort()
      .join(" ");
    if (!turns.has(key)) turns.set(key, turned);
  }
  return [...turns.values()];
}

/**
 * Rejetons : à son heure, chaque cellule fait naître sur l'une des cases
 * libres à côté d'elle. Sans case libre, elle attend la fois suivante. La case
 * est tirée du cycle et de la place du parent : la même partie rejoue pareil.
 */
function evaluateSapling(
  { every, offsets }: SaplingEvolutionDefinition,
  { grid, occupied, sources, cycle }: EvaluationInput,
): EvolutionProposal {
  const births: EvolutionBirth[] = [];
  for (const { index: parent, adultAtCycle } of sources) {
    const age = cycle - adultAtCycle;
    if (age <= 0 || age % every !== 0) continue;
    const index = drawFreeTile(
      grid,
      parent,
      offsets,
      (tile) => !occupied.has(tile),
      cycle,
    );
    if (index !== undefined) births.push({ index, parentIndices: [parent] });
  }
  return { births, deaths: [] };
}

/**
 * Floraison : chaque case libre qui touche assez de cellules fertiles de
 * l'essence. Ses rejetons ne sont pas proposés ici : ils n'ont lieu que si la
 * case est gagnée (`resolveOffshoots`).
 */
function evaluateBloom(
  { minimumParents, offsets }: BloomEvolutionDefinition,
  { grid, occupied, sources }: EvaluationInput,
): EvolutionProposal {
  const parentsByTile = new Map<CellIndex, CellIndex[]>();
  for (const { index: parent, reproductionPoints } of sources) {
    // Épuisée, ou encore une pousse : elle ne compte pas comme parent.
    if (reproductionPoints <= 0) continue;
    grid.forEachNeighborIndex(parent, (tile) => {
      if (occupied.has(tile)) return;
      const parents = parentsByTile.get(tile);
      if (parents) parents.push(parent);
      else parentsByTile.set(tile, [parent]);
    });
  }
  const births = [...parentsByTile]
    .filter(([, parents]) => parents.length >= minimumParents)
    .sort(([left], [right]) => left - right)
    .map(([index, parentIndices]): EvolutionBirth => ({
      index,
      parentIndices,
      offshoots: offsets,
    }));
  return { births, deaths: [] };
}

function evaluateRelativeSequence(input: EvaluationInput): EvolutionProposal {
  const births: EvolutionBirth[] = [];
  for (const source of input.sources) {
    const offset = nextSequenceOffset(source.behaviors, input.behaviors);
    if (!offset) continue;
    const { grid } = input;
    const { x, y } = grid.translate(grid.positionOf(source.index), offset);
    if (!grid.contains(x, y)) continue;
    const index = grid.indexOf(x, y);
    if (!input.occupied.has(index)) {
      births.push({ index, parentIndices: [source.index] });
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
