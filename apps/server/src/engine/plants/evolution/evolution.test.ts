import { describe, expect, it } from "vitest";
import { squareGrid } from "@/shared/content/map/squareGrid";
import { hexGrid } from "@/shared/content/map/hexGrid";
import { packIndex, type CellOffset } from "@/shared/content/map/grid";
import { BehaviorCatalog } from "@/shared/content/catalogs/BehaviorCatalog";
import { EssenceCatalog } from "@/shared/content/catalogs/EssenceCatalog";
import {
  BUILTIN_BEHAVIOR_DEFINITIONS,
  builtinBehaviorsOf,
} from "@/shared/content/catalogs/builtinBehaviors";
import { BUILTIN_ESSENCE_DEFINITIONS } from "@/shared/content/catalogs/builtinEssences";
import {
  BIRTH_SHAPES,
  birthShapeBehaviorId,
  birthShapeForm,
  DEFAULT_FAMILY_BIRTH_SHAPE,
  type BirthFamilyId,
  type BirthShapeId,
} from "@/shared/content/birthShapes";
import { inheritBehaviorSet } from "./inheritance";
import { resolveBirthCompetition } from "./competition";
import type { EssenceGeneration, EvolutionCellSnapshot } from "./types";
import {
  computeEvolutionGenerations,
  evaluateEvolutionBehavior,
} from "./generations";

const behaviors = new BehaviorCatalog(BUILTIN_BEHAVIOR_DEFINITIONS);
const essences = new EssenceCatalog(BUILTIN_ESSENCE_DEFINITIONS, behaviors);
const grid = squareGrid({ width: 7, height: 7 });
/** Aucun joueur n'a posé de waypoint. */
const NO_WAYPOINTS = new Map<string, never>();

/** Suite de naissances de test : ↓, ↓, →, avec un décalage répété. */
const SEQUENCE = {
  id: "test-sequence",
  kind: "cell.relative-sequence",
  inheritableScore: -1,
  offsets: [
    { x: 0, y: 1 },
    { x: 0, y: 1 },
    { x: 1, y: 0 },
  ],
} as const;
const withSequence = new BehaviorCatalog([
  ...BUILTIN_BEHAVIOR_DEFINITIONS,
  SEQUENCE,
]);
const sequenceAt = (cursor: number, inheritanceRemaining = -1) => ({
  behaviorId: SEQUENCE.id,
  inheritanceRemaining,
  state: { kind: "sequence-cursor" as const, cursor },
});

describe("immutable Plants definitions parity", () => {
  it.each([
    {
      family: "static",
      essenceId: "static",
      alive: [[3, 3]],
      expectedBirth: null,
    },
    {
      family: "Game of Life",
      essenceId: "game-of-life",
      alive: [
        [2, 3],
        [3, 3],
        [4, 3],
      ],
      expectedBirth: [3, 2],
    },
    {
      family: "HighLife",
      essenceId: "high-life",
      alive: [
        [2, 2],
        [3, 2],
        [4, 2],
        [2, 3],
        [4, 3],
        [3, 4],
      ],
      expectedBirth: [3, 3],
    },
    {
      family: "Flora",
      essenceId: "flora",
      alive: birthParentsAround(3, 3, "flora"),
      expectedBirth: [3, 3],
    },
    {
      family: "Mushroom",
      essenceId: "mushroom",
      alive: birthParentsAround(3, 3, "mushroom"),
      expectedBirth: [3, 3],
    },
    {
      family: "Tree",
      essenceId: "tree",
      alive: birthParentsAround(3, 3, "tree"),
      expectedBirth: [3, 3],
    },
  ])("preserves $family evolution", ({ essenceId, alive, expectedBirth }) => {
    const cells = alive.map(([x, y]) => cell(x, y, essenceId));
    const generations = computeEvolutionGenerations(
      { grid, cycle: 1, cells, waypoints: NO_WAYPOINTS },
      essences,
      behaviors,
    );
    if (!expectedBirth) {
      expect(generations[0].births).toEqual([]);
      expect(generations[0].outputIndices).toEqual(
        new Set([packIndex(3, 3, grid.width)]),
      );
    } else {
      expect(generations[0].births.map(({ index }) => index)).toContain(
        packIndex(expectedBirth[0], expectedBirth[1], grid.width),
      );
    }
  });

  it("keeps HighLife B6 distinct from Conway", () => {
    const alive = [
      [2, 2],
      [3, 2],
      [4, 2],
      [2, 3],
      [4, 3],
      [3, 4],
    ];
    const highLife = computeEvolutionGenerations(
      {
        grid,
        cycle: 1,
        cells: alive.map(([x, y]) => cell(x, y, "high-life")),
        waypoints: NO_WAYPOINTS,
      },
      essences,
      behaviors,
    );
    const conway = computeEvolutionGenerations(
      {
        grid,
        cycle: 1,
        cells: alive.map(([x, y]) => cell(x, y, "game-of-life")),
        waypoints: NO_WAYPOINTS,
      },
      essences,
      behaviors,
    );
    const center = packIndex(3, 3, grid.width);
    expect(highLife[0].births.some(({ index }) => index === center)).toBe(true);
    expect(conway[0].births.some(({ index }) => index === center)).toBe(false);
  });

  it("is deterministic for identical snapshots", () => {
    const cells = [
      [2, 3],
      [3, 3],
      [4, 3],
    ].map(([x, y]) => cell(x, y, "game-of-life"));
    const run = () =>
      computeEvolutionGenerations(
        { grid, cycle: 8, cells, waypoints: NO_WAYPOINTS },
        essences,
        behaviors,
      ).map((generation) => ({
        essenceId: generation.essenceId,
        teamId: generation.teamId,
        output: [...generation.outputIndices],
        births: generation.births,
      }));
    expect(run()).toEqual(run());
  });

  it("captures deterministic multi-team competition and payments", () => {
    const teamA = [cell(1, 1), cell(2, 1), cell(3, 1)];
    const teamB = [
      cell(1, 2, "game-of-life", "b", "p2"),
      cell(2, 2, "game-of-life", "b", "p2"),
    ];
    const target = packIndex(2, 3, grid.width);
    const generations: EssenceGeneration[] = [
      generation(
        "a",
        target,
        teamA.map(({ index }) => index),
      ),
      generation(
        "b",
        target,
        teamB.map(({ index }) => index),
      ),
    ];
    const result = resolveBirthCompetition(
      generations,
      [...teamA, ...teamB],
      5,
      essences,
    );
    expect(result.acceptedBirths.get(target)?.teamId).toBe("a");
    expect([...result.reproductionCosts.values()]).toEqual([1, 1, 1]);
  });

  function inheritFrom(
    behavior: ReturnType<typeof sequenceAt>,
    catalog = withSequence,
  ) {
    const parent = { ...cell(1, 1), behaviors: [behavior] };
    return inheritBehaviorSet(
      [{ index: parent.index, paidPoints: 1 }],
      new Map([[parent.index, parent]]),
      4,
      10,
      catalog,
    );
  }

  it("inherits serializable state with a deterministic finite budget", () => {
    const inherited = inheritFrom(sequenceAt(0, 2));
    // Seule la progression est transmise : la suite reste dans la définition.
    expect(inherited).toEqual([sequenceAt(1, 1)]);
    expect(() => JSON.stringify(inherited)).not.toThrow();
  });

  it("wraps the inherited cursor at the end of the sequence", () => {
    const last = SEQUENCE.offsets.length - 1;
    expect(inheritFrom(sequenceAt(last))).toEqual([sequenceAt(0)]);
  });

  it("leaves a cursor untouched when its sequence is unknown", () => {
    expect(inheritFrom(sequenceAt(1), behaviors)).toEqual([sequenceAt(1)]);
  });

  describe("relative birth sequence", () => {
    const rule = behaviors.get("turning-mushroom-sequence-birth");

    function birthsFrom(
      source: EvolutionCellSnapshot,
      catalog = withSequence,
      occupied: ReadonlyArray<number> = [],
    ) {
      const indices = new Set([source.index]);
      return evaluateEvolutionBehavior(rule, {
        grid,
        occupied: new Set([source.index, ...occupied]),
        familyIndices: indices,
        sourceIndices: indices,
        sources: [source],
        behaviors: catalog,
        cycle: 1,
        waypoints: NO_WAYPOINTS,
      }).births;
    }
    const source = (cursor: number) => ({
      ...cell(3, 3, "turning-mushroom"),
      behaviors: [sequenceAt(cursor)],
    });

    it.each(SEQUENCE.offsets.map((offset, cursor) => ({ cursor, offset })))(
      "births at step $cursor of the sequence its definition declares",
      ({ cursor, offset }) => {
        expect(birthsFrom(source(cursor))).toEqual([
          {
            index: packIndex(3 + offset.x, 3 + offset.y, grid.width),
            parentIndices: [packIndex(3, 3, grid.width)],
          },
        ]);
      },
    );

    it("births nothing on an occupied cell", () => {
      const first = SEQUENCE.offsets[0];
      const target = packIndex(3 + first.x, 3 + first.y, grid.width);
      expect(birthsFrom(source(0), withSequence, [target])).toEqual([]);
    });

    it("births nothing without a sequence, or with a broken cursor", () => {
      expect(birthsFrom(cell(3, 3, "turning-mushroom"))).toEqual([]);
      // Curseur sans définition de suite dans le catalogue.
      expect(birthsFrom(source(0), behaviors)).toEqual([]);
      expect(birthsFrom(source(-1))).toEqual([]);
      expect(birthsFrom(source(0.5))).toEqual([]);
    });
  });

  it("serializes catalogs without simulation methods", () => {
    const serialized = JSON.parse(JSON.stringify(essences.values()));
    expect(serialized).toHaveLength(BUILTIN_ESSENCE_DEFINITIONS.length);
    expect(
      serialized.every((definition: object) =>
        Object.values(definition).every((value) => typeof value !== "function"),
      ),
    ).toBe(true);
  });
});

// Chaque forme est vérifiée pour elle-même : ces cas ne dépendent pas de la
// forme attribuée aux familles dans FAMILY_BIRTH_SHAPE.
describe("birth shapes", () => {
  const shapes: ReadonlyArray<{
    shapeId: BirthShapeId;
    parents: ReadonlyArray<readonly [number, number]>;
  }> = [
    {
      shapeId: "cross",
      parents: [
        [3, 2],
        [2, 3],
        [4, 3],
        [3, 4],
      ],
    },
    {
      shapeId: "ring",
      parents: [
        [2, 2],
        [3, 2],
        [4, 2],
        [2, 3],
        [4, 3],
        [2, 4],
        [3, 4],
        [4, 4],
      ],
    },
    {
      shapeId: "diagonal",
      parents: [
        [2, 2],
        [4, 2],
        [2, 4],
        [4, 4],
      ],
    },
  ];
  const center = packIndex(3, 3, grid.width);

  function birthsOf(
    shapeId: BirthShapeId,
    parents: ReadonlyArray<readonly [number, number]>,
  ) {
    const sources = parents.map(([x, y]) => cell(x, y, "static"));
    const indices = new Set(sources.map(({ index }) => index));
    return evaluateEvolutionBehavior(
      behaviors.get(birthShapeBehaviorId(shapeId)),
      {
        grid,
        occupied: indices,
        familyIndices: indices,
        sourceIndices: indices,
        sources,
        behaviors,
        cycle: 1,
        waypoints: NO_WAYPOINTS,
      },
    ).births;
  }

  it.each(shapes)(
    "births the centre of a complete $shapeId",
    ({ shapeId, parents }) => {
      const births = birthsOf(shapeId, parents);
      expect(births.map(({ index }) => index)).toEqual([center]);
      expect([...births[0].parentIndices].sort((a, b) => a - b)).toEqual(
        parents
          .map(([x, y]) => packIndex(x, y, grid.width))
          .sort((a, b) => a - b),
      );
    },
  );

  it.each(shapes)(
    "gives a family the $shapeId chosen for the current game",
    ({ shapeId, parents }) => {
      const cells = parents.map(([x, y]) => cell(x, y, "tree"));
      const birthsWith = (chosen: BirthShapeId | undefined) =>
        computeEvolutionGenerations(
          { grid, cycle: 1, cells, waypoints: NO_WAYPOINTS },
          essences,
          behaviors,
          { birthShapeOf: () => chosen },
        )[0].births.map(({ index }) => index);

      expect(birthsWith(shapeId)).toContain(center);
      // Une famille sans forme ne fait naître aucune cellule par ce biais.
      expect(birthsWith(undefined)).toEqual([]);
    },
  );

  it.each(shapes)(
    "births nothing when a $shapeId misses a parent",
    ({ shapeId, parents }) => {
      expect(birthsOf(shapeId, parents.slice(1))).toEqual([]);
    },
  );
});

describe("a birth shape read in every direction of the grid", () => {
  const hex = hexGrid({ width: 7, height: 7 });
  const hexBehaviors = new BehaviorCatalog(builtinBehaviorsOf("hex"));
  const hexEssences = new EssenceCatalog(
    BUILTIN_ESSENCE_DEFINITIONS,
    hexBehaviors,
  );
  const CENTER = { x: 3, y: 3 };
  const triangle = birthShapeForm("cross", "hex").offsets;
  const turned = triangle.map((offset) => hex.rotateOffset(offset, 60));

  const hexCells = (essenceId: string, offsets: ReadonlyArray<CellOffset>) =>
    offsets.map((offset) => {
      const { x, y } = hex.translate(CENTER, offset);
      return cell(x, y, essenceId);
    });
  const generationsOf = (cells: ReadonlyArray<EvolutionCellSnapshot>) =>
    computeEvolutionGenerations(
      { grid: hex, cycle: 1, cells, waypoints: NO_WAYPOINTS },
      hexEssences,
      hexBehaviors,
      { birthShapeOf: () => "cross" },
    );
  const centerBirths = (cells: ReadonlyArray<EvolutionCellSnapshot>) =>
    generationsOf(cells)
      .flatMap(({ births }) => births)
      .filter(({ index }) => index === hex.indexOf(CENTER.x, CENTER.y));

  it.each(["mushroom", "tree"])(
    "lets a %s be born in either triangle of a hexagonal cell",
    (essenceId) => {
      expect(turned).not.toEqual(triangle);
      for (const offsets of [triangle, turned]) {
        expect(centerBirths(hexCells(essenceId, offsets))).toHaveLength(1);
        expect(centerBirths(hexCells(essenceId, offsets.slice(1)))).toEqual([]);
      }
      // Trois voisines qui se suivent ne sont un triangle dans aucun sens.
      expect(
        centerBirths(hexCells(essenceId, hex.neighborOffsets.slice(0, 3))),
      ).toEqual([]);
    },
  );

  it("falls back on the other triangle when the first cannot pay", () => {
    const ring = [
      ...hexCells("mushroom", triangle),
      ...hexCells("mushroom", turned),
    ];
    expect(centerBirths(ring)).toHaveLength(2);
    const cells = ring.map((parent, rank) =>
      rank < triangle.length ? { ...parent, reproductionPoints: 0 } : parent,
    );

    const { acceptedBirths } = resolveBirthCompetition(
      generationsOf(cells),
      cells,
      1,
      hexEssences,
    );

    const birth = acceptedBirths.get(hex.indexOf(CENTER.x, CENTER.y));
    expect(birth?.parentContributions.map(({ index }) => index).sort()).toEqual(
      cells
        .slice(triangle.length)
        .map(({ index }) => index)
        .sort(),
    );
  });

  it("proposes a square shape once: turned, it is the same", () => {
    const cells = birthParentsAround(3, 3, "tree").map(([x, y]) =>
      cell(x!, y!, "tree"),
    );
    const births = computeEvolutionGenerations(
      { grid, cycle: 1, cells, waypoints: NO_WAYPOINTS },
      essences,
      behaviors,
    )[0]!.births;
    expect(births.map(({ index }) => index)).toEqual([
      packIndex(3, 3, grid.width),
    ]);
  });
});

/** Parents de la forme de lancement de la famille autour de la case (x, y). */
function birthParentsAround(
  x: number,
  y: number,
  familyId: BirthFamilyId,
): number[][] {
  return BIRTH_SHAPES[DEFAULT_FAMILY_BIRTH_SHAPE[familyId]].square.offsets.map(
    (offset) => [x + offset.x, y + offset.y],
  );
}

function cell(
  x: number,
  y: number,
  essenceId = "game-of-life",
  teamId = "a",
  playerId = "p1",
): EvolutionCellSnapshot {
  return {
    index: packIndex(x, y, grid.width),
    essenceId,
    reproductionPoints: 10,
    playerId,
    teamId,
    behaviors: [],
    bornAtCycle: 0,
  };
}

function generation(
  teamId: string,
  target: number,
  parents: number[],
): EssenceGeneration {
  return {
    essenceId: "game-of-life",
    teamId,
    inputIndices: new Set(parents),
    outputIndices: new Set([...parents, target]),
    births: [{ index: target, parentIndices: parents }],
  };
}
