import { defineComponent } from "../../Core/ECS/ComponentType";

export interface LifecycleStateComponent {
  readonly bornAtCycle: number;
}

export const LifecycleStateComponentType =
  defineComponent<LifecycleStateComponent>("plants.lifecycle-state");
