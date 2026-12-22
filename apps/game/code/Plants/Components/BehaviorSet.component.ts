import type { BehaviorInstance } from "@/shared/contracts/Behavior";
import { defineComponent } from "../../Core/ECS/ComponentType";

export type { BehaviorInstance };

export interface BehaviorSetComponent {
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
}

export const BehaviorSetComponentType = defineComponent<BehaviorSetComponent>(
  "plants.behavior-set",
);

export function createBehaviorSet(
  behaviors: ReadonlyArray<Readonly<BehaviorInstance>>,
): Readonly<BehaviorSetComponent> {
  const ids = new Set<string>();
  const frozen = behaviors.map((behavior) => {
    if (!behavior.behaviorId.trim() || ids.has(behavior.behaviorId)) {
      throw new RangeError("behavior ids must be unique and non-empty");
    }
    if (
      !Number.isSafeInteger(behavior.inheritanceRemaining) ||
      behavior.inheritanceRemaining < -1
    ) {
      throw new RangeError("invalid behavior inheritance budget");
    }
    ids.add(behavior.behaviorId);
    return Object.freeze({
      ...behavior,
      state: behavior.state && Object.freeze({ ...behavior.state }),
    });
  });
  return Object.freeze({ behaviors: Object.freeze(frozen) });
}

export function createBehaviorSetFromIds(
  behaviorIds: ReadonlyArray<string>,
): Readonly<BehaviorSetComponent> {
  return createBehaviorSet(
    behaviorIds.map((behaviorId) => ({
      behaviorId,
      inheritanceRemaining: 0,
    })),
  );
}
