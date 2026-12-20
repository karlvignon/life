import { describe, expect, it } from "vitest";
import type { EssenceId } from "../../../../../shared/cards/Card.type";
import type {
  CycleHookContext,
  HookTileSnapshot,
  MapQuery,
} from "../../Types/Lifecycle.type";
import type { PlaceableRotation } from "../../../Cards/Model/Placeable";
import {
  FormationHealBehavior,
  type FormationHealBehaviorDefinition,
} from "./FormationHealBehavior.component";

const BEHAVIOR_ID = "heal-mushroom-formation";
const BASE_DEFINITION = {
  type: "formation-heal",
  id: BEHAVIOR_ID,
  inheritableScore: 0,
  every: 10,
  amount: 5,
  target: { offsetX: 0, offsetY: -1 },
  requiredNeighbors: [
    { offsetX: -1, offsetY: -1 },
    { offsetX: 1, offsetY: -1 },
  ],
  requiredEssenceId: "mushroom",
} as const satisfies FormationHealBehaviorDefinition;

const ROTATED_FORMATIONS: ReadonlyArray<{
  readonly rotation: PlaceableRotation;
  readonly target: readonly [number, number];
  readonly neighbors: ReadonlyArray<readonly [number, number]>;
}> = [
  {
    rotation: 0,
    target: [5, 4],
    neighbors: [
      [4, 4],
      [6, 4],
    ],
  },
  {
    rotation: 90,
    target: [6, 5],
    neighbors: [
      [6, 4],
      [6, 6],
    ],
  },
  {
    rotation: 180,
    target: [5, 6],
    neighbors: [
      [6, 6],
      [4, 6],
    ],
  },
  {
    rotation: 270,
    target: [4, 5],
    neighbors: [
      [4, 6],
      [4, 4],
    ],
  },
];

describe("FormationHealBehavior", () => {
  it.each(ROTATED_FORMATIONS)(
    "heals one living target for a complete $rotation° formation",
    ({ rotation, target, neighbors }) => {
      const behavior = new FormationHealBehavior(BASE_DEFINITION);
      const context = createFormationContext({ rotation, target, neighbors });

      expect(behavior.onCycle(context)).toEqual([
        {
          type: "heal",
          target: { x: target[0], y: target[1] },
          amount: 5,
        },
      ]);
    },
  );

  it("runs only on multiples of its configured cycle interval", () => {
    const behavior = new FormationHealBehavior(BASE_DEFINITION);
    const formation = ROTATED_FORMATIONS[0]!;

    expect(
      behavior.onCycle(createFormationContext({ ...formation, cycle: 9 })),
    ).toEqual([]);
    expect(
      behavior.onCycle(createFormationContext({ ...formation, cycle: 10 })),
    ).toHaveLength(1);
    expect(
      behavior.onCycle(createFormationContext({ ...formation, cycle: 20 })),
    ).toHaveLength(1);
  });

  it("requires every neighbor to be living", () => {
    const behavior = new FormationHealBehavior(BASE_DEFINITION);
    const formation = ROTATED_FORMATIONS[0]!;
    const context = createFormationContext({
      ...formation,
      neighbors: [formation.neighbors[0]!],
    });

    expect(behavior.onCycle(context)).toEqual([]);
  });

  it.each([
    {
      label: "another essence",
      override: { essenceId: "flora" },
    },
    {
      label: "the behavior missing",
      override: { behaviorIds: [] },
    },
    {
      label: "another rotation",
      override: { rotation: 90 as const },
    },
  ])("rejects a required neighbor with $label", ({ override }) => {
    const behavior = new FormationHealBehavior(BASE_DEFINITION);
    const formation = ROTATED_FORMATIONS[0]!;
    const context = createFormationContext({
      ...formation,
      firstNeighborOverride: override,
    });

    expect(behavior.onCycle(context)).toEqual([]);
  });

  it("uses the source essence when no required essence is configured", () => {
    const behavior = new FormationHealBehavior({
      ...BASE_DEFINITION,
      requiredEssenceId: undefined,
    });
    const formation = ROTATED_FORMATIONS[0]!;
    const matchingContext = createFormationContext({
      ...formation,
      selfEssenceId: "flora",
      neighborEssenceId: "flora",
    });
    const otherEssenceContext = createFormationContext({
      ...formation,
      selfEssenceId: "flora",
      neighborEssenceId: "mushroom",
    });

    expect(behavior.onCycle(matchingContext)).toHaveLength(1);
    expect(behavior.onCycle(otherEssenceContext)).toEqual([]);
  });

  it("does nothing when the heal target is not living", () => {
    const behavior = new FormationHealBehavior(BASE_DEFINITION);
    const formation = ROTATED_FORMATIONS[0]!;
    const context = createFormationContext({
      ...formation,
      includeTarget: false,
    });

    expect(behavior.onCycle(context)).toEqual([]);
  });

  it("is immutable and decrements a finite inheritance score", () => {
    const behavior = new FormationHealBehavior({
      ...BASE_DEFINITION,
      inheritableScore: 2,
    });

    expect(Object.isFrozen(behavior)).toBe(true);
    const child = behavior.inherit();
    expect(child).toBeInstanceOf(FormationHealBehavior);
    expect(child?.inheritableScore).toBe(1);

    const grandchild = child?.inherit();
    expect(grandchild).toBeInstanceOf(FormationHealBehavior);
    expect(grandchild?.inheritableScore).toBe(0);
    expect(grandchild?.inherit()).toBeNull();
  });

  it("validates its declarative definition", () => {
    expect(
      () => new FormationHealBehavior({ ...BASE_DEFINITION, id: " " }),
    ).toThrow(RangeError);
    expect(
      () => new FormationHealBehavior({ ...BASE_DEFINITION, every: 0 }),
    ).toThrow(RangeError);
    expect(
      () => new FormationHealBehavior({ ...BASE_DEFINITION, amount: -1 }),
    ).toThrow(RangeError);
    expect(
      () =>
        new FormationHealBehavior({
          ...BASE_DEFINITION,
          target: { offsetX: 0.5, offsetY: 0 },
        }),
    ).toThrow(RangeError);
    expect(
      () =>
        new FormationHealBehavior({
          ...BASE_DEFINITION,
          requiredNeighbors: [],
        }),
    ).toThrow(RangeError);
    expect(
      () =>
        new FormationHealBehavior({
          ...BASE_DEFINITION,
          requiredNeighbors: [
            { offsetX: 1, offsetY: 0 },
            { offsetX: 1, offsetY: 0 },
          ],
        }),
    ).toThrow(RangeError);
    expect(
      () =>
        new FormationHealBehavior({
          ...BASE_DEFINITION,
          requiredEssenceId: "",
        }),
    ).toThrow(RangeError);
  });
});

interface FormationContextOptions {
  readonly rotation: PlaceableRotation;
  readonly target: readonly [number, number];
  readonly neighbors: ReadonlyArray<readonly [number, number]>;
  readonly cycle?: number;
  readonly includeTarget?: boolean;
  readonly selfEssenceId?: EssenceId;
  readonly neighborEssenceId?: EssenceId;
  readonly firstNeighborOverride?: Partial<HookTileSnapshot>;
}

function createFormationContext({
  rotation,
  target,
  neighbors,
  cycle = 10,
  includeTarget = true,
  selfEssenceId = "mushroom",
  neighborEssenceId = "mushroom",
  firstNeighborOverride,
}: FormationContextOptions): CycleHookContext {
  const self = createSnapshot(5, 5, {
    essenceId: selfEssenceId,
    rotation,
  });
  const tiles = [
    self,
    ...neighbors.map(([x, y], index) =>
      createSnapshot(x, y, {
        essenceId: neighborEssenceId,
        rotation,
        behaviorIds: [BEHAVIOR_ID],
        ...(index === 0 ? firstNeighborOverride : undefined),
      }),
    ),
    ...(includeTarget
      ? [createSnapshot(target[0], target[1], { essenceId: "tree" })]
      : []),
  ];

  return {
    cycle,
    self,
    map: createMapQuery(tiles),
    weather: Object.freeze({
      cycle,
      season: "Spring",
      windStrength: 0,
      degrees: 20,
    }),
  };
}

function createSnapshot(
  x: number,
  y: number,
  overrides: Partial<HookTileSnapshot> = {},
): HookTileSnapshot {
  return Object.freeze({
    index: y * 20 + x,
    x,
    y,
    lifeId: `life:${x}:${y}`,
    essenceId: "mushroom",
    data: Object.freeze({ life: 100, maximumLife: 100, reproducibility: 10 }),
    provenance: Object.freeze({
      kind: "player-placement" as const,
      playerId: "test-player",
    }),
    rotation: 0,
    behaviorIds: Object.freeze([BEHAVIOR_ID]),
    ...overrides,
  });
}

function createMapQuery(snapshots: ReadonlyArray<HookTileSnapshot>): MapQuery {
  const byPosition = new Map(
    snapshots.map((snapshot) => [`${snapshot.x},${snapshot.y}`, snapshot]),
  );

  return Object.freeze({
    bounds: Object.freeze({ width: 20, height: 20 }),
    getTile: (x: number, y: number) => byPosition.get(`${x},${y}`) ?? null,
    getLivingTiles: () => snapshots,
  });
}
