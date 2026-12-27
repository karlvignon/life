import { z } from "zod";
import { CommandId } from "./fields";

/** Réglage : météo imposée à la place de celle de la saison. */
export const SetWeatherOverrideDto = z.object({
  commandId: CommandId,
  /** `null` retire l'override. */
  override: z
    .object({
      enabled: z.boolean(),
      windStrength: z.number(),
      degrees: z.number(),
    })
    .nullable(),
});
export type SetWeatherOverrideDto = z.infer<typeof SetWeatherOverrideDto>;
