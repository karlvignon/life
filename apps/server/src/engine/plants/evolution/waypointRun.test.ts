import { describe, expect, it } from "vitest";
import { toBehaviorInstance } from "@/shared/content/behaviorInstances";
import type {
  BehaviorInstance,
  RunnerCourse,
} from "@/shared/content/behaviors";
import { SPROUT_2_RUNNER } from "@/shared/content/cards/EssenceBehaviors";
import { BehaviorCatalog } from "@/shared/content/catalogs/BehaviorCatalog";
import {
  oppositeOffset,
  scaleOffset,
  type CellOffset,
} from "@/shared/content/map/grid";
import { GRID_KINDS, createMapGrid } from "@/shared/content/map/mapGrid";
import { inheritBehaviorInstances } from "./inheritance";
import type { EvolutionCellSnapshot } from "./types";
import {
  afterRunnerBirth,
  courseCell,
  courseToward,
  headingOf,
  proposeRunnerBirth,
  withBirthState,
} from "./waypointRun";

/**
 * La règle de course, sans moteur : ce qu'une tête décide d'un instantané.
 * Les parties entières sont dans `engine/sprout2Run.test.ts`.
 */

const SIZE = 21;
const BUFFER = SPROUT_2_RUNNER.bufferCycles;
const PLAYER = "p1";
const OTHER_BEHAVIOR: BehaviorInstance = {
  behaviorId: "other",
  inheritanceRemaining: 2,
};

describe("the heading of an offset", () => {
  it.each([
    [
      { x: 6, y: 2 },
      { x: 3, y: 1 },
    ],
    [
      { x: -6, y: 4 },
      { x: -3, y: 2 },
    ],
    [
      { x: 0, y: -5 },
      { x: 0, y: -1 },
    ],
    [
      { x: 7, y: 0 },
      { x: 1, y: 0 },
    ],
    [
      { x: 3, y: 1 },
      { x: 3, y: 1 },
    ],
    [
      { x: -4, y: -4 },
      { x: -1, y: -1 },
    ],
  ])("of %o is %o", (offset, heading) => {
    expect(headingOf(offset)).toEqual(heading);
  });

  it("is none for no offset at all", () => {
    expect(headingOf({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });

  it("is the same however far the offset reaches", () => {
    const heading = { x: 2, y: -5 };
    for (const factor of [1, 2, 3, 7]) {
      expect(headingOf(scaleOffset(heading, factor))).toEqual(heading);
    }
  });
});

describe.each(GRID_KINDS)("a run on a map of %s cells", (gridKind) => {
  const grid = createMapGrid(gridKind, { width: SIZE, height: SIZE });
  const behaviors = new BehaviorCatalog([SPROUT_2_RUNNER], gridKind);
  const at = ({ x, y }: CellOffset) => grid.indexOf(x, y);
  const START: CellOffset = { x: 10, y: 10 };
  const TOWARD: CellOffset = { x: 3, y: 1 };
  const waypointAt = (offset: CellOffset, revision = 1) => ({
    index: at(grid.translate(START, offset)),
    revision,
  });
  /** La droite d'un cap, case par case, tant qu'elle est tracée. */
  const lineOf = (
    course: Pick<RunnerCourse, "origin" | "heading">,
    to: number,
  ) =>
    Array.from({ length: to + 1 }, (_, step) => courseCell(grid, course, step));

  const headAt = (
    position: CellOffset,
    course?: RunnerCourse,
    bornAtCycle = 0,
  ): EvolutionCellSnapshot => ({
    index: at(position),
    essenceId: "runner-essence",
    reproductionPoints: 5,
    playerId: PLAYER,
    teamId: "team",
    rotationDegrees: 0,
    bornAtCycle,
    behaviors: [
      OTHER_BEHAVIOR,
      {
        ...toBehaviorInstance(SPROUT_2_RUNNER),
        state: course ? { kind: "runner", course } : { kind: "runner" },
      },
    ],
  });
  const propose = (
    source: EvolutionCellSnapshot,
    world: {
      waypoint?: { index: number; revision: number };
      obstacles?: CellOffset[];
      allies?: CellOffset[];
      cycle?: number;
    } = {},
  ) => {
    const allies = new Set([source.index, ...(world.allies ?? []).map(at)]);
    return proposeRunnerBirth(source, {
      grid,
      cycle: world.cycle ?? BUFFER,
      occupied: new Set([...allies, ...(world.obstacles ?? []).map(at)]),
      allies,
      waypoints: new Map(world.waypoint ? [[PLAYER, world.waypoint]] : []),
      behaviors,
    });
  };

  describe("its course", () => {
    it("is taken from the head toward the waypoint, by the smallest offset pointing there", () => {
      const course = courseToward(
        grid,
        at(START),
        undefined,
        waypointAt(scaleOffset(TOWARD, 2), 4),
      );

      expect(course).toEqual({
        origin: at(START),
        heading: headingOf(
          grid.offsetBetween(
            START,
            grid.translate(START, scaleOffset(TOWARD, 2)),
          ),
        ),
        step: 0,
        revision: 4,
      });
    });

    it("is kept while the waypoint has not moved, and without any waypoint", () => {
      const course: RunnerCourse = {
        origin: at(START),
        heading: { x: 1, y: 0 },
        step: 3,
        revision: 4,
      };
      const elsewhere = at(grid.translate(START, { x: 0, y: 4 }));

      expect(courseToward(grid, elsewhere, course, waypointAt(TOWARD, 4))).toBe(
        course,
      );
      expect(courseToward(grid, elsewhere, course, undefined)).toBe(course);
      expect(courseToward(grid, elsewhere, undefined, undefined)).toBe(
        undefined,
      );
    });

    it("is taken anew, from where the head stands, when the waypoint has moved", () => {
      const course: RunnerCourse = {
        origin: at(START),
        heading: { x: 1, y: 0 },
        step: 3,
        revision: 4,
      };
      const head = grid.translate(START, { x: 3, y: 0 });
      const target = grid.translate(head, { x: 0, y: 4 });

      expect(
        courseToward(grid, at(head), course, {
          index: at(target),
          revision: 5,
        }),
      ).toEqual({
        origin: at(head),
        heading: headingOf(grid.offsetBetween(head, target)),
        step: 0,
        revision: 5,
      });
    });

    it("is kept, and the waypoint held for reached, when the head stands on it", () => {
      const course: RunnerCourse = {
        origin: at(START),
        heading: { x: 1, y: 0 },
        step: 3,
        revision: 4,
      };
      const here = { index: at(START), revision: 9 };

      expect(courseToward(grid, at(START), course, here)).toEqual({
        ...course,
        revision: 9,
      });
      expect(courseToward(grid, at(START), undefined, here)).toBe(undefined);
    });

    it("draws the straight path to the waypoint, then carries on the same way", () => {
      const course = courseToward(
        grid,
        at(START),
        undefined,
        waypointAt(TOWARD),
      )!;
      const reached = grid.stepLength(course.heading);
      const waypoint = grid.translate(START, TOWARD);

      expect(lineOf(course, reached)).toEqual(
        grid.findStraightPath(START, waypoint),
      );
      // Au-delà du waypoint, la même droite reprise de son bout.
      expect(lineOf(course, 3 * reached).slice(reached)).toEqual([
        ...grid.findStraightPath(waypoint, grid.translate(waypoint, TOWARD)),
        ...grid
          .findStraightPath(
            grid.translate(waypoint, TOWARD),
            grid.translate(waypoint, scaleOffset(TOWARD, 2)),
          )
          .slice(1),
      ]);
    });

    it("goes one adjacent cell at a time, and is the same line wherever the waypoint sits on it", () => {
      const near = courseToward(
        grid,
        at(START),
        undefined,
        waypointAt(TOWARD),
      )!;
      const far = courseToward(
        grid,
        at(START),
        undefined,
        waypointAt(scaleOffset(TOWARD, 2)),
      )!;
      const line = lineOf(near, 8);

      expect(lineOf(far, 8)).toEqual(line);
      for (let step = 1; step < line.length; step++) {
        expect(
          grid.stepLength(grid.offsetBetween(line[step - 1]!, line[step]!)),
        ).toBe(1);
      }
    });
  });

  describe("its head", () => {
    it("proposes the next cell of its line, as its only parent, and hands its course on", () => {
      const waypoint = waypointAt(TOWARD, 7);
      const source = headAt(START);
      const birth = propose(source, { waypoint })!;
      const course = courseToward(grid, at(START), undefined, waypoint)!;

      expect(birth).toEqual({
        index: at(courseCell(grid, course, 1)),
        parentIndices: [source.index],
        rotationDegrees: source.rotationDegrees,
        behaviorState: {
          behaviorId: SPROUT_2_RUNNER.id,
          state: { kind: "runner", course: { ...course, step: 1 } },
        },
      });
    });

    it("proposes nothing before its buffer is full, and proposes the cycle it fills", () => {
      const waypoint = waypointAt(TOWARD);
      const born = 12;
      const source = headAt(START, undefined, born);

      for (let waited = 0; waited < BUFFER; waited++) {
        expect(propose(source, { waypoint, cycle: born + waited })).toBe(
          undefined,
        );
      }
      expect(propose(source, { waypoint, cycle: born + BUFFER })).toBeDefined();
    });

    it("proposes nothing without a course nor a waypoint", () => {
      expect(propose(headAt(START))).toBe(undefined);
    });

    it("proposes nothing once it has passed the baton", () => {
      const trail: EvolutionCellSnapshot = {
        ...headAt(START),
        behaviors: afterRunnerBirth(
          headAt(START).behaviors,
          SPROUT_2_RUNNER.id,
        )!,
      };

      expect(propose(trail, { waypoint: waypointAt(TOWARD) })).toBe(undefined);
    });

    it("never carries where the waypoint is, only its course", () => {
      const waypoint = waypointAt(scaleOffset(TOWARD, 2), 7);
      const birth = propose(headAt(START), { waypoint })!;

      expect(JSON.stringify(birth.behaviorState)).not.toContain(
        String(waypoint.index),
      );
      expect(Object.keys(birth.behaviorState!.state)).toEqual([
        "kind",
        "course",
      ]);
    });

    it("jumps over its own kind to the first free cell of its line", () => {
      const waypoint = waypointAt(TOWARD);
      const course = courseToward(grid, at(START), undefined, waypoint)!;
      const birth = propose(headAt(START), {
        waypoint,
        allies: [courseCell(grid, course, 1), courseCell(grid, course, 2)],
      })!;

      expect(birth.index).toBe(at(courseCell(grid, course, 3)));
      expect(birth.behaviorState!.state).toEqual({
        kind: "runner",
        course: { ...course, step: 3 },
      });
    });

    it("steps aside of what blocks its line, without advancing on it", () => {
      const waypoint = waypointAt(TOWARD);
      const course = courseToward(grid, at(START), undefined, waypoint)!;
      const wall = courseCell(grid, course, 1);
      const goal = courseCell(grid, course, 2);
      const birth = propose(headAt(START), { waypoint, obstacles: [wall] })!;
      const detour = grid.findContourningPath(
        START,
        goal,
        (index) => index === at(wall),
      );

      expect(birth.index).toBe(at(detour[1]!));
      expect(birth.index).not.toBe(at(wall));
      // Le détour passe par une case hors de la droite : le rang ne bouge pas.
      expect(birth.index).not.toBe(at(goal));
      expect(birth.behaviorState!.state).toEqual({ kind: "runner", course });
    });

    it("takes its line again from beside it, at the rank it reaches", () => {
      const waypoint = waypointAt(TOWARD);
      const course = courseToward(grid, at(START), undefined, waypoint)!;
      const wall = courseCell(grid, course, 1);
      const goal = courseCell(grid, course, 2);
      const detour = grid.findContourningPath(
        START,
        goal,
        (index) => index === at(wall),
      );
      // La tête née à côté de la droite, juste avant d'y revenir.
      const beside = detour.at(-2)!;
      const birth = propose(headAt(beside, course), {
        waypoint,
        obstacles: [wall],
        allies: detour.slice(0, -2),
      })!;

      expect(birth.index).toBe(at(goal));
      expect(birth.behaviorState!.state).toEqual({
        kind: "runner",
        course: { ...course, step: 2 },
      });
    });

    it("leaves through its own kind when everything else walls it in, and is born past it", () => {
      const waypoint = waypointAt(TOWARD);
      const course = courseToward(grid, at(START), undefined, waypoint)!;
      const ahead = courseCell(grid, course, 1);
      const goal = courseCell(grid, course, 2);
      // La seule issue est derrière elle, et une des siennes s'y tient.
      const door = grid.translate(
        START,
        oppositeOffset(grid.offsetBetween(START, ahead)),
      );
      const walls = grid.adjacentOffsets
        .map((offset) => grid.translate(START, offset))
        .filter((cell) => at(cell) !== at(door));
      expect(walls.map(at)).toContain(at(ahead));
      const blocked = new Set(walls.map(at));
      const way = grid.findContourningPath(START, goal, (index) =>
        blocked.has(index),
      );
      expect(way[1]).toEqual(door);
      expect(way.length).toBeGreaterThan(3);

      const birth = propose(headAt(START), {
        waypoint,
        obstacles: walls,
        allies: [door],
      })!;

      // Ni sur la porte, déjà prise, ni nulle part ailleurs que sur ce chemin.
      expect(birth.index).toBe(at(way[2]!));
      expect(birth.behaviorState!.state).toEqual({ kind: "runner", course });
    });

    it("proposes nothing when no way leads to its line", () => {
      const waypoint = waypointAt(TOWARD);

      expect(
        propose(headAt(START), {
          waypoint,
          obstacles: grid.adjacentOffsets.map((offset) =>
            grid.translate(START, offset),
          ),
        }),
      ).toBe(undefined);
    });

    it("proposes nothing when its line has left the map", () => {
      const edge: CellOffset = { x: SIZE - 1, y: 10 };
      const east = grid.adjacentOffsets.find(({ x, y }) => x === 1 && y === 0)!;
      const course: RunnerCourse = {
        origin: at(edge),
        heading: east,
        step: 0,
        revision: 1,
      };

      expect(propose(headAt(edge, course))).toBe(undefined);
    });

    it("follows the waypoint of its own player only", () => {
      const source = headAt(START);

      expect(
        proposeRunnerBirth(source, {
          grid,
          cycle: BUFFER,
          occupied: new Set([source.index]),
          allies: new Set([source.index]),
          waypoints: new Map([["someone-else", waypointAt(TOWARD)]]),
          behaviors,
        }),
      ).toBe(undefined);
    });
  });
});

describe("the baton of a run", () => {
  const head = toBehaviorInstance(SPROUT_2_RUNNER);
  const course: RunnerCourse = {
    origin: 4,
    heading: { x: 1, y: 0 },
    step: 2,
    revision: 3,
  };

  it("is given to the newborn: the state the rule chose, on that behavior alone", () => {
    const inherited = [
      OTHER_BEHAVIOR,
      { behaviorId: head.behaviorId, inheritanceRemaining: -1 },
    ];
    const born = withBirthState(inherited, {
      behaviorId: head.behaviorId,
      state: { kind: "runner", course },
    });

    expect(born).toEqual([
      OTHER_BEHAVIOR,
      {
        behaviorId: head.behaviorId,
        inheritanceRemaining: -1,
        state: { kind: "runner", course },
      },
    ]);
    expect(born[0]).toBe(OTHER_BEHAVIOR);
  });

  it("is given to no one when the newborn did not inherit the behavior", () => {
    expect(
      withBirthState([OTHER_BEHAVIOR], {
        behaviorId: head.behaviorId,
        state: { kind: "runner", course },
      }),
    ).toEqual([OTHER_BEHAVIOR]);
  });

  it("leaves the parent: it keeps the behavior, without any state", () => {
    const parent = [OTHER_BEHAVIOR, head];
    const trail = afterRunnerBirth(parent, head.behaviorId)!;

    expect(trail).toEqual([
      OTHER_BEHAVIOR,
      {
        behaviorId: head.behaviorId,
        inheritanceRemaining: head.inheritanceRemaining,
      },
    ]);
    expect(trail[1]).not.toHaveProperty("state");
    // La liste est remplacée, jamais retouchée.
    expect(parent[1]).toBe(head);
    expect(head.state).toEqual({ kind: "runner" });
  });

  it("is given by the run alone: a cell born of a head by any other rule is a trail", () => {
    const catalog = new BehaviorCatalog([SPROUT_2_RUNNER]);
    const following = { ...head, state: { kind: "runner" as const, course } };

    for (const parent of [head, following]) {
      const born = inheritBehaviorInstances([parent], catalog);

      expect(born).toEqual([
        {
          behaviorId: head.behaviorId,
          inheritanceRemaining: head.inheritanceRemaining,
        },
      ]);
      expect(born[0]).not.toHaveProperty("state");
    }
  });

  it("is not passed twice: a cell without it has nothing to change", () => {
    const trail = afterRunnerBirth([OTHER_BEHAVIOR, head], head.behaviorId)!;

    expect(afterRunnerBirth(trail, head.behaviorId)).toBe(null);
    expect(afterRunnerBirth([OTHER_BEHAVIOR], head.behaviorId)).toBe(null);
  });
});
