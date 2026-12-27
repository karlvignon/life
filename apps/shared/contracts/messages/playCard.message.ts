import { z } from "zod";
import { CellCoordinate, CommandId, Identifier } from "./fields";

/** Jouer une carte de sa main : la case visée et l'orientation du motif. */
export const PlayCardDto = z.object({
  commandId: CommandId,
  cardId: Identifier,
  /** Coin haut-gauche du motif orienté. */
  x: CellCoordinate,
  y: CellCoordinate,
  /**
   * En degrés, sens horaire : une orientation d'un type de grille, carrée
   * (quart de tour) ou hexagonale (sixième de tour). Le moteur refuse celle
   * que la grille de la partie n'a pas (`ROTATION_INVALID`).
   */
  rotation: z.literal([0, 60, 90, 120, 180, 240, 270, 300]),
});
export type PlayCardDto = z.infer<typeof PlayCardDto>;
