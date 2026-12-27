import type { BehaviorDisplay } from "@/shared/content/behaviorDisplay";
import {
  getCardPower,
  type CardPowerDefinition,
  type CardPowerId,
} from "@/shared/content/cards/CardPower";
import { contentMessage, type Message } from "../../Core/I18n/Message";

/** Un pouvoir tel qu'une case ou une légende le montre. */
export interface PowerMarkView {
  readonly id: CardPowerId;
  readonly label: Message;
  /** Icône et couleur de son comportement, les mêmes que sur la carte. */
  readonly display: BehaviorDisplay;
}

/**
 * Les marques de ces pouvoirs, dans leur ordre. Un pouvoir qui n'est plus au
 * jeu n'a rien à montrer : il est passé.
 */
export function presentPowerMarks(
  powerIds: Iterable<CardPowerId>,
): ReadonlyArray<PowerMarkView> {
  return [...powerIds].flatMap((powerId) => {
    const power = getCardPower(powerId);
    return power
      ? [
          Object.freeze({
            id: power.id,
            label: describePowerLabel(power),
            display: power.behavior.display,
          }),
        ]
      : [];
  });
}

export function describePowerLabel({
  id,
  label,
}: Pick<CardPowerDefinition, "id" | "label">): Message {
  return contentMessage(`powers.${id}.label`, label);
}
