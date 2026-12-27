import type {
  BehaviorInstance,
  BehaviorState,
  RunnerCourse,
} from "@/shared/content/behaviors";
import type { BehaviorCatalog } from "@/shared/content/catalogs/BehaviorCatalog";
import {
  isRunnerReady,
  runnerBuffer,
  runnerOf,
} from "@/shared/content/runners";
import {
  scaleOffset,
  type CellIndex,
  type CellOffset,
  type MapGrid,
} from "@/shared/content/map/grid";
import type {
  BirthBehaviorState,
  EvolutionBirth,
  EvolutionCellSnapshot,
  EvolutionWaypoint,
} from "./types";

/**
 * Course vers un waypoint (`evolution.waypoint-run`, `cell.waypoint-runner`).
 *
 * Une course n'a qu'une **tête** : la cellule qui porte l'état `runner`. Elle
 * seule fait naître, une case à la fois ; son nouveau-né devient la tête, et
 * elle une traînée, sans état, qui ne fait plus rien.
 *
 * La tête suit un **cap** : une droite qui part de la case où le cap a été
 * pris, passe par le waypoint visé et continue au-delà. Elle n'a aucune
 * notion d'arrivée : seuls sa reproductibilité et le bord de la carte
 * arrêtent une course.
 */

function greatestCommonDivisor(a: number, b: number): number {
  let [left, right] = [Math.abs(a), Math.abs(b)];
  // `> 0` et non `!== 0` : un décalage qui n'est pas un nombre ne boucle pas.
  while (right > 0) [left, right] = [right, left % right];
  return left;
}

/**
 * Direction d'un décalage : le plus petit décalage entier qui pointe du même
 * côté. Aucun angle n'est calculé : la droite est ce décalage répété.
 */
export function headingOf(offset: Readonly<CellOffset>): CellOffset {
  const divisor = greatestCommonDivisor(offset.x, offset.y);
  return divisor === 0
    ? { x: 0, y: 0 }
    : { x: offset.x / divisor + 0, y: offset.y / divisor + 0 };
}

/**
 * Le cap que suit une tête ce cycle-ci.
 *
 * Un waypoint posé ou déplacé depuis son dernier cap lui en fait prendre un
 * nouveau, de sa case vers lui. Si elle se tient déjà dessus, il n'y a pas
 * de direction à prendre : elle garde son cap, et tient ce waypoint pour
 * atteint. Sans waypoint, elle garde son cap ; sans cap non plus, elle
 * attend.
 */
export function courseToward(
  grid: MapGrid,
  index: CellIndex,
  course: Readonly<RunnerCourse> | undefined,
  waypoint: Readonly<EvolutionWaypoint> | undefined,
): Readonly<RunnerCourse> | undefined {
  if (!waypoint || waypoint.revision === course?.revision) return course;
  const heading = headingOf(
    grid.offsetBetween(grid.positionOf(index), grid.positionOf(waypoint.index)),
  );
  if (heading.x === 0 && heading.y === 0) {
    return course && { ...course, revision: waypoint.revision };
  }
  return { origin: index, heading, step: 0, revision: waypoint.revision };
}

/**
 * Case de rang `step` sur la droite d'un cap ; elle peut tomber hors de la
 * carte. La droite est la ligne de son `heading`, reprise de son bout autant
 * de fois qu'il faut : la prolonger ne change rien de ce qui est tracé.
 */
export function courseCell(
  grid: MapGrid,
  course: Pick<RunnerCourse, "origin" | "heading">,
  step: number,
): CellOffset {
  const line = grid.straightLine(course.heading);
  const period = line.length - 1;
  const laps = Math.floor(step / period);
  const start = grid.translate(
    grid.positionOf(course.origin),
    scaleOffset(course.heading, laps),
  );
  return grid.translate(start, line[step - laps * period]!);
}

interface RunInput {
  readonly grid: MapGrid;
  readonly cycle: number;
  readonly occupied: ReadonlySet<CellIndex>;
  /** Cellules de la même essence et de la même équipe : une course les traverse. */
  readonly allies: ReadonlySet<CellIndex>;
  readonly waypoints: ReadonlyMap<string, Readonly<EvolutionWaypoint>>;
  readonly behaviors: BehaviorCatalog;
}

/**
 * La naissance que propose une cellule, si elle est la tête d'une course,
 * prête, et qu'elle a où aller :
 *
 * 1. son but est la première case libre de sa droite, après celle qu'elle a
 *    atteinte ;
 * 2. si rien d'autre que des alliées ne l'en sépare, elle y va par la
 *    droite ; sinon par le plus court chemin qui contourne ce qui n'est pas
 *    une alliée. Aucun chemin : elle attend, et réessaiera ;
 * 3. la naissance est la première case de ce chemin qui n'est pas une
 *    alliée. Elle traverse donc les siennes, au lieu de les longer.
 */
export function proposeRunnerBirth(
  source: Readonly<EvolutionCellSnapshot>,
  input: RunInput,
): EvolutionBirth | undefined {
  const { grid, occupied, allies } = input;
  const definitionOf = (id: string) => input.behaviors.find(id);
  const runner = runnerOf(source.behaviors, definitionOf);
  const buffer = runnerBuffer(
    source.behaviors,
    definitionOf,
    source.bornAtCycle,
    input.cycle,
  );
  if (!runner || !buffer || !isRunnerReady(buffer)) return undefined;
  const course = courseToward(
    grid,
    source.index,
    runner.course,
    input.waypoints.get(source.playerId),
  );
  if (!course) return undefined;

  // Au-delà, la droite a quitté la carte pour de bon : il n'y a pas deux
  // cases de la carte à plus de pas l'une de l'autre.
  const reach = course.step + grid.width + grid.height;
  let goal: { readonly step: number; readonly index: CellIndex } | undefined;
  /** Vrai tant que la droite ne passe que par des alliées. */
  let throughAllies = true;
  for (let step = course.step + 1; step <= reach && !goal; step++) {
    const cell = courseCell(grid, course, step);
    if (!grid.contains(cell.x, cell.y)) {
      throughAllies = false;
      continue;
    }
    const index = grid.indexOf(cell.x, cell.y);
    if (!occupied.has(index)) goal = { step, index };
    else if (!allies.has(index)) throughAllies = false;
  }
  if (!goal) return undefined;

  const position = grid.positionOf(source.index);
  const onCourse =
    grid.indexOf(position.x, position.y) ===
    indexOrNone(grid, courseCell(grid, course, course.step));
  let birth = goal.index;
  if (!(onCourse && throughAllies)) {
    const path = grid.findContourningPath(
      position,
      grid.positionOf(goal.index),
      (index) => occupied.has(index) && !allies.has(index),
    );
    const next = path
      .slice(1)
      .map(({ x, y }) => grid.indexOf(x, y))
      .find((index) => !allies.has(index));
    if (next === undefined) return undefined;
    birth = next;
  }

  const state: BehaviorState = {
    kind: "runner",
    course: {
      ...course,
      // Hors de sa droite, la course n'a pas avancé dessus.
      step: birth === goal.index ? goal.step : course.step,
    },
  };
  return {
    index: birth,
    parentIndices: [source.index],
    rotationDegrees: source.rotationDegrees,
    behaviorState: { behaviorId: runner.instance.behaviorId, state },
  };
}

function indexOrNone(grid: MapGrid, cell: Readonly<CellOffset>): CellIndex {
  return grid.contains(cell.x, cell.y) ? grid.indexOf(cell.x, cell.y) : -1;
}

/** Comportements du nouveau-né, avec l'état que la règle de sa naissance lui donne. */
export function withBirthState(
  instances: ReadonlyArray<Readonly<BehaviorInstance>>,
  { behaviorId, state }: Readonly<BirthBehaviorState>,
): ReadonlyArray<Readonly<BehaviorInstance>> {
  return Object.freeze(
    instances.map((instance) =>
      instance.behaviorId === behaviorId
        ? Object.freeze({ ...instance, state: Object.freeze(state) })
        : instance,
    ),
  );
}

/**
 * Comportements d'une tête qui vient de faire naître : elle passe la main,
 * et ne porte plus d'état. `null` si elle n'en portait pas.
 */
export function afterRunnerBirth(
  instances: ReadonlyArray<Readonly<BehaviorInstance>>,
  behaviorId: string,
): ReadonlyArray<Readonly<BehaviorInstance>> | null {
  if (
    !instances.some(
      (instance) => instance.behaviorId === behaviorId && instance.state,
    )
  ) {
    return null;
  }
  return Object.freeze(
    instances.map((instance) => {
      if (instance.behaviorId !== behaviorId) return instance;
      const { behaviorId: id, inheritanceRemaining } = instance;
      return Object.freeze({ behaviorId: id, inheritanceRemaining });
    }),
  );
}
