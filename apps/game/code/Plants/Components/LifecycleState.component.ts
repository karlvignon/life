import { defineComponent } from "../../Core/ECS/ComponentType";

export type BirthCause = "placement" | "simulation" | "hook";

export interface LifecycleStateComponent {
  readonly bornAtCycle: number;
}

/**
 * Marqueur posé à la naissance et retiré par LifecycleSystem une fois les
 * hooks de naissance exécutés. La requête sur ce marqueur ne visite que les
 * nouveau-nés.
 */
export interface NewbornComponent {
  readonly cause: BirthCause;
}

export const LifecycleStateComponentType =
  defineComponent<LifecycleStateComponent>("plants.lifecycle-state");
export const NewbornComponentType =
  defineComponent<NewbornComponent>("plants.newborn");
