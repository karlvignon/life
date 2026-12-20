import { defineComponent } from "../../Core/ECS/ComponentType";

export type CellLifecycleEvent =
  | {
      readonly type: "CellBorn";
      readonly cycle: number;
      readonly cause: "placement" | "simulation" | "hook";
    }
  | { readonly type: "CellCycled"; readonly cycle: number }
  | {
      readonly type: "CellDied";
      readonly cycle: number;
      readonly cause: "damage" | "evolution" | "weather" | "replacement";
    };

export interface LifecycleStateComponent {
  readonly bornAtCycle: number;
  readonly events: ReadonlyArray<CellLifecycleEvent>;
}

export const LifecycleStateComponentType =
  defineComponent<LifecycleStateComponent>("plants.lifecycle-state");
