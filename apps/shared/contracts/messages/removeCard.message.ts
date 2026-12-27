import { z } from "zod";
import { CommandId, Identifier } from "./fields";

/** Réglage : retirer de sa main une carte behavior, sans la jouer. */
export const RemoveCardDto = z.object({
  commandId: CommandId,
  cardId: Identifier,
});
export type RemoveCardDto = z.infer<typeof RemoveCardDto>;
