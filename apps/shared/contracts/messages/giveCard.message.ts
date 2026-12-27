import { z } from "zod";
import { CommandId, Identifier } from "./fields";

/**
 * Réglage : se donner un exemplaire neuf d'une carte behavior, sans le
 * gagner. `cardId` est la carte du jeu, pas un exemplaire déjà donné.
 */
export const GiveCardDto = z.object({
  commandId: CommandId,
  cardId: Identifier,
  capacity: z.int().min(1),
});
export type GiveCardDto = z.infer<typeof GiveCardDto>;
