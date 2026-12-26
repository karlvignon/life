import type { EssenceId } from "../essences";
import {
  BehaviorInheritanceScore,
  type CardBehaviorDefinition,
} from "./Card.type";

/** Suite de naissances d'un Turning mushroom : ↓, ↓, →, →, puis recommence. */
export const TURNING_MUSHROOM_SEQUENCE: CardBehaviorDefinition = Object.freeze({
  kind: "cell.relative-sequence" as const,
  id: "turning-mushroom-sequence",
  inheritableScore: BehaviorInheritanceScore.INFINITE,
  offsets: Object.freeze([
    Object.freeze({ x: 0, y: 1 }),
    Object.freeze({ x: 0, y: 1 }),
    Object.freeze({ x: 1, y: 0 }),
    Object.freeze({ x: 1, y: 0 }),
  ]),
});

/**
 * Comportements qu'une cellule reçoit avec son essence, quand la carte qui la
 * pose est dessinée par un joueur : sans eux, l'essence ne ferait rien. Ils
 * viennent avec l'essence, et ne se paient pas en plus d'elle.
 */
const ESSENCE_CELL_BEHAVIORS: Readonly<
  Record<EssenceId, ReadonlyArray<CardBehaviorDefinition>>
> = Object.freeze({
  "turning-mushroom": Object.freeze([TURNING_MUSHROOM_SEQUENCE]),
});

export function essenceCellBehaviors(
  essenceId: EssenceId | undefined,
): ReadonlyArray<CardBehaviorDefinition> {
  return (essenceId && ESSENCE_CELL_BEHAVIORS[essenceId]) || [];
}
