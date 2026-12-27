import { z } from "zod";

/** Rang d'une place dans l'effectif de la partie, à partir de 0. */
export const SeatIndex = z.int().min(0).max(255);

/** Avant le lancement : changer de place. */
export const TakeSeatDto = z.object({ seat: SeatIndex });
export type TakeSeatDto = z.infer<typeof TakeSeatDto>;
