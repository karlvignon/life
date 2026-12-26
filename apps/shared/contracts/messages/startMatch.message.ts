import { z } from "zod";

/** L'hôte lance la partie, quand toutes les places sont prises. */
export const StartMatchDto = z.object({});
export type StartMatchDto = z.infer<typeof StartMatchDto>;
