import { z } from "zod";
import { CommandId } from "./fields";

/** Réglage : règles de partie des cartes. Un champ absent ne change pas. */
export const SetCardRulesDto = z.object({
  commandId: CommandId,
  staminaCostsDisabled: z.boolean().optional(),
});
export type SetCardRulesDto = z.infer<typeof SetCardRulesDto>;
