import { z } from "zod";
import { SeatIndex } from "./takeSeat.message";

/** Ce qu'un client joint à sa demande d'entrée dans une room de partie. */
export const JoinMatchDto = z.object({
  /**
   * Configuration souhaitée pour une room à créer. Relue réglage par réglage
   * par le serveur, qui peut l'ignorer selon sa politique.
   */
  config: z.unknown().optional(),
  /**
   * Place voulue. Prise entre-temps, l'entrée est refusée. Absente : la
   * première place libre.
   */
  seat: SeatIndex.optional(),
});
export type JoinMatchDto = z.infer<typeof JoinMatchDto>;
