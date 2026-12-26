import { z } from "zod";
import { CommandId } from "./fields";

/** Réglage : vitesse de la simulation, que le serveur ramène dans ses bornes. */
export const SetSpeedDto = z.object({
  commandId: CommandId,
  stepsPerSecond: z.number().min(0),
});
export type SetSpeedDto = z.infer<typeof SetSpeedDto>;
