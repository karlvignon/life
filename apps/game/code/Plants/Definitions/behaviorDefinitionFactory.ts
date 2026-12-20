import type {
  CellBehaviorDefinition,
  CellMapEffectDefinition,
} from "@/shared/contracts/Behavior";
import type {
  BehaviorDefinition,
  LifecycleEffectDefinition,
} from "./BehaviorDefinition";

/** Convertit les contrats déclaratifs externes à la frontière de catalogue. */
export function toBehaviorDefinition(
  input: Readonly<CellBehaviorDefinition>,
): BehaviorDefinition | null {
  switch (input.type) {
    case "seed-range":
    case "blind-seeding":
    case "relative-birth-sequence":
      return null;
    case "formation-heal":
      return {
        id: input.id,
        kind: "lifecycle.formation-heal",
        inheritableScore: input.inheritableScore,
        every: input.every,
        amount: input.amount,
        target: { x: input.target.offsetX, y: input.target.offsetY },
        requiredNeighbors: input.requiredNeighbors.map(
          ({ offsetX, offsetY }) => ({
            x: offsetX,
            y: offsetY,
          }),
        ),
        requiredEssenceId: input.requiredEssenceId,
      };
    case "lifecycle-effects":
      return {
        id: input.id,
        kind: "lifecycle.effects",
        inheritableScore: input.inheritableScore,
        onBirth: input.onBirth?.map(toLifecycleEffect),
        onCycle: input.onCycle && {
          every: input.onCycle.every ?? 1,
          effects: input.onCycle.effects.map(toLifecycleEffect),
        },
        onDeath: input.onDeath?.map(toLifecycleEffect),
      };
  }
}

function toLifecycleEffect(
  effect: Readonly<CellMapEffectDefinition>,
): LifecycleEffectDefinition {
  const target = { x: effect.target.offsetX, y: effect.target.offsetY };
  switch (effect.type) {
    case "spawn-essence":
      return { ...effect, target };
    case "damage":
    case "heal":
      return { ...effect, target };
    case "tile-data:add":
      return {
        type: "cell-state:add",
        target,
        property:
          effect.property === "reproducibility"
            ? "reproductionPoints"
            : effect.property,
        value: effect.value,
      };
    case "modifier:add":
    case "modifier:remove":
      return { ...effect, target };
  }
}
