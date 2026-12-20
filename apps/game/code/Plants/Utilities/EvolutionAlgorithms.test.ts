import { describe, expect, it } from "vitest";
import { packIndex } from "@/shared/contracts/Grid";
import { BehaviorCatalog } from "../Resources/BehaviorCatalog.resource";
import { EssenceCatalog } from "../Resources/EssenceCatalog.resource";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "../Definitions/catalogs/builtinBehaviors";
import { BUILTIN_ESSENCE_DEFINITIONS } from "../Definitions/catalogs/builtinEssences";
import type { EntityId } from "../../Core/ECS/EntityId";
import {
  computeEvolutionGenerations,
  inheritBehaviorSet,
  resolveBirthCompetition,
  type EssenceGeneration,
  type EvolutionCellSnapshot,
} from "./EvolutionAlgorithms";

const behaviors = new BehaviorCatalog(BUILTIN_BEHAVIOR_DEFINITIONS);
const essences = new EssenceCatalog(BUILTIN_ESSENCE_DEFINITIONS, behaviors);
const bounds = { width: 7, height: 7 };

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
      alive: [
        [2, 2],
        [3, 2],
        [4, 2],
        [2, 3],
        [4, 3],
        [2, 4],
        [3, 4],
        [4, 4],
      ],
      expectedBirth: [3, 3],
    },
    {
      family: "Mushroom",
      essenceId: "mushroom",
      alive: [
        [3, 2],
        [2, 3],
        [4, 3],
        [3, 4],
      ],
      expectedBirth: [3, 3],
    },
    {
      family: "Tree",
      essenceId: "tree",
      alive: [
        [2, 2],
        [4, 2],
        [2, 4],
        [4, 4],
      ],
      expectedBirth: [3, 3],
    },
  ])("preserves $family evolution", ({ essenceId, alive, expectedBirth }) => {
    const cells = alive.map(([x, y], entityId) =>
      cell(entityId + 1, x, y, essenceId),
    );
    const generations = computeEvolutionGenerations(
      { bounds, cycle: 1, cells },
      essences,
      behaviors,
    );
    if (!expectedBirth) {
      expect(generations[0].births).toEqual([]);
      expect(generations[0].outputIndices).toEqual(
        new Set([packIndex(3, 3, bounds.width)]),
      );
    } else {
      expect(generations[0].births.map(({ index }) => index)).toContain(
        packIndex(expectedBirth[0], expectedBirth[1], bounds.width),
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
        bounds,
        cycle: 1,
        cells: alive.map(([x, y], id) => cell(id + 1, x, y, "high-life")),
      },
      essences,
      behaviors,
    );
    const conway = computeEvolutionGenerations(
      {
        bounds,
        cycle: 1,
        cells: alive.map(([x, y], id) => cell(id + 1, x, y, "game-of-life")),
      },
      essences,
      behaviors,
    );
    const center = packIndex(3, 3, bounds.width);
    expect(highLife[0].births.some(({ index }) => index === center)).toBe(true);
    expect(conway[0].births.some(({ index }) => index === center)).toBe(false);
  });

  it("is deterministic for identical snapshots", () => {
    const cells = [
      [2, 3],
      [3, 3],
      [4, 3],
    ].map(([x, y], id) => cell(id + 1, x, y, "game-of-life"));
    const run = () =>
      computeEvolutionGenerations(
        { bounds, cycle: 8, cells },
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
    const teamA = [cell(1, 1, 1), cell(2, 2, 1), cell(3, 3, 1)];
    const teamB = [
      cell(4, 1, 2, "game-of-life", "b", "p2"),
      cell(5, 2, 2, "game-of-life", "b", "p2"),
    ];
    const target = packIndex(2, 3, bounds.width);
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

  it("inherits serializable state with a deterministic finite budget", () => {
    const parent = {
      ...cell(1, 1, 1),
      behaviors: [
        {
          behaviorId: "relative-birth-sequence",
          inheritanceRemaining: 2,
          state: {
            cursor: 0,
            offsets: [
              { x: 0, y: 1 },
              { x: 1, y: 0 },
            ],
          },
        },
      ],
    };
    const inherited = inheritBehaviorSet(
      [{ index: parent.index, paidPoints: 1 }],
      new Map([[parent.index, parent]]),
      4,
      10,
    );
    expect(inherited).toEqual([
      {
        behaviorId: "relative-birth-sequence",
        inheritanceRemaining: 1,
        state: {
          cursor: 1,
          offsets: [
            { x: 0, y: 1 },
            { x: 1, y: 0 },
          ],
        },
      },
    ]);
    expect(() => JSON.stringify(inherited)).not.toThrow();
  });

  it("serializes catalogs without simulation methods", () => {
    const serialized = JSON.parse(JSON.stringify(essences.values()));
    expect(serialized).toHaveLength(8);
    expect(
      serialized.every((definition: object) =>
        Object.values(definition).every((value) => typeof value !== "function"),
      ),
    ).toBe(true);
  });
});

function cell(
  entityId: number,
  x: number,
  y: number,
  essenceId = "game-of-life",
  teamId = "a",
  playerId = "p1",
): EvolutionCellSnapshot {
  return {
    entityId: entityId as EntityId,
    index: packIndex(x, y, bounds.width),
    essenceId,
    reproductionPoints: 10,
    playerId,
    teamId,
    rotationDegrees: 0,
    behaviors: [],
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
    births: [{ index: target, parentIndices: parents, rotationDegrees: 0 }],
  };
}
