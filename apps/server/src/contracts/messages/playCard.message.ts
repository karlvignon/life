import { z } from "zod";
import { CellCoordinate, CommandId, Identifier } from "./fields";

/** Jouer une carte de sa main : la case visée et l'orientation du motif. */
export const PlayCardDto = z.object({
  commandId: CommandId,
  cardId: Identifier,
  /** Coin haut-gauche du motif orienté. */
  x: CellCoordinate,
  y: CellCoordinate,
  rotation: z.literal([0, 90, 180, 270]),
});
export type PlayCardDto = z.infer<typeof PlayCardDto>;
