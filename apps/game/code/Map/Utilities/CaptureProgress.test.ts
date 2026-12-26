import { describe, expect, it } from "vitest";
import { toBehaviorInstance } from "@/server/src/content/behaviorInstances";
import { createBehaviorCatalog } from "@/server/src/content/catalogs/BehaviorCatalog";
import {
  SACRED_TREE_CAPTURE_BEHAVIOR,
  SACRED_TREE_CAPTURE_CYCLES,
  SACRED_TREE_POINT_BEHAVIOR,
} from "@/server/src/content/fixtures";
import { captureProgressOf } from "./CaptureProgress";

const catalog = createBehaviorCatalog();
const definitionOf = (id: string) => catalog.find(id);
const capturable = toBehaviorInstance(SACRED_TREE_CAPTURE_BEHAVIOR);

describe("captureProgressOf", () => {
  it("is null for a cell that cannot be captured", () => {
    expect(captureProgressOf([], definitionOf)).toBeNull();
    expect(
      captureProgressOf(
        [toBehaviorInstance(SACRED_TREE_POINT_BEHAVIOR)],
        definitionOf,
      ),
    ).toBeNull();
  });

  it("starts from zero while nobody meets the condition", () => {
    expect(captureProgressOf([capturable], definitionOf)).toEqual({
      cycles: 0,
      required: SACRED_TREE_CAPTURE_CYCLES,
      playerId: null,
    });
  });

  it("reads who is capturing, and for how long", () => {
    expect(
      captureProgressOf(
        [
          {
            ...capturable,
            state: {
              kind: "capture-progress",
              playerId: "player-2",
              cycles: 3,
            },
          },
        ],
        definitionOf,
      ),
    ).toEqual({
      cycles: 3,
      required: SACRED_TREE_CAPTURE_CYCLES,
      playerId: "player-2",
    });
  });
});
