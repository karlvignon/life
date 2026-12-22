import { defineComponent, defineTag } from "../../Core/ECS/ComponentType";

export interface LifecycleStateComponent {
  readonly bornAtCycle: number;
}

export const LifecycleStateComponentType =
  defineComponent<LifecycleStateComponent>("plants.lifecycle-state");

/**
 * Posé à la naissance et retiré par `plants.lifecycle` une fois les effets
 * de naissance exécutés. La requête sur ce tag ne visite que les nouveau-nés.
 */
export const NewbornTag = defineTag("plants.newborn");

/**
 * Cellule condamnée par l'évolution ou la météo pendant ce pas. Elle reste en
 * vie jusqu'à `plants.lifecycle`, qui exécute ses effets de mort puis la
 * détruit. Poser le tag deux fois revient à le poser une fois : plusieurs
 * règles peuvent condamner la même cellule sans se coordonner.
 */
export const DyingTag = defineTag("plants.dying");
