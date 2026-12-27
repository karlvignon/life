import { z } from "zod";
import { CellCoordinate, CommandId, Identifier } from "./fields";

/** Jouer une carte de sa main : la case visée. */
export const PlayCardDto = z.object({
  commandId: CommandId,
  cardId: Identifier,
  /** Coin haut-gauche du motif. */
  x: CellCoordinate,
  y: CellCoordinate,
});
export type PlayCardDto = z.infer<typeof PlayCardDto>;
