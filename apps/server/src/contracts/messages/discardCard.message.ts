import { z } from "zod";
import { CommandId, Identifier } from "./fields";

/**
 * Retirer de sa main une carte que le joueur a créée pendant cette partie.
 * Les cartes avec lesquelles il est entré ne se retirent pas.
 */
export const DiscardCardDto = z.object({
  commandId: CommandId,
  cardId: Identifier,
});
export type DiscardCardDto = z.infer<typeof DiscardCardDto>;
