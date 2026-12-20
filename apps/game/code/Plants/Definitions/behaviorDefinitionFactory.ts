import type {
  CellBehaviorDefinition,
  CellMapEffectDefinition,
} from "@/shared/contracts/Behavior";
import {
  BLIND_SEEDING_BEHAVIOR_ID,
  SEED_RANGE_BEHAVIOR_ID,
} from "../../Core/Contracts/Cell.contract";
import type { BehaviorInstance } from "../Components/BehaviorSet.component";
import {
  INFINITE_INHERITANCE,
  NO_INHERITANCE,
  type BehaviorDefinition,
  type LifecycleEffectDefinition,
} from "./BehaviorDefinition";

export const RELATIVE_BIRTH_SEQUENCE_BEHAVIOR_ID = "relative-birth-sequence";

/**
 * Instance portée par une cellule posée depuis une carte : identifiant du
 * comportement, budget d'héritage et état propre à la cellule.
 */
export function toBehaviorInstance(
  input: Readonly<CellBehaviorDefinition>,
): Readonly<BehaviorInstance> {
  switch (input.type) {
    case "seed-range":
      return Object.freeze({
        behaviorId: SEED_RANGE_BEHAVIOR_ID,
        inheritanceRemaining: INFINITE_INHERITANCE,
        state: Object.freeze({ value: input.value }),
      });
    case "blind-seeding":
      return Object.freeze({
        behaviorId: BLIND_SEEDING_BEHAVIOR_ID,
        inheritanceRemaining: NO_INHERITANCE,
      });
    case "lifecycle-effects":
    case "formation-heal":
      return Object.freeze({
        behaviorId: input.id,
        inheritanceRemaining: input.inheritableScore,
      });
    case "relative-birth-sequence":
      return Object.freeze({
        behaviorId: RELATIVE_BIRTH_SEQUENCE_BEHAVIOR_ID,
        inheritanceRemaining: input.inheritableScore,
        state: Object.freeze({
          cursor: 0,
          offsets: Object.freeze(
            input.offsets.map(({ offsetX, offsetY }) =>
              Object.freeze({ x: offsetX, y: offsetY }),
            ),
          ),
        }),
      });
  }
}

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
