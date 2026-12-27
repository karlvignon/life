import { z } from "zod";
import { CommandId } from "./fields";

/** Réglage : vider la carte de toutes ses cellules. */
export const ClearMapDto = z.object({ commandId: CommandId });
export type ClearMapDto = z.infer<typeof ClearMapDto>;
