import { defineComponent } from "../../Core/ECS/ComponentType";

export interface BehaviorInstance {
  readonly behaviorId: string;
  readonly inheritanceRemaining: number;
  readonly state?: Readonly<Record<string, unknown>>;
}

export interface BehaviorSetComponent {
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
  /** Vue compatible, dérivée à la création et sérialisable. */
  readonly behaviorIds: ReadonlyArray<string>;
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
  return Object.freeze({
    behaviors: Object.freeze(frozen),
    behaviorIds: Object.freeze(frozen.map(({ behaviorId }) => behaviorId)),
  });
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
