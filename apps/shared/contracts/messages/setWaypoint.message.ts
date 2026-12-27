import { z } from "zod";
import { CellCoordinate, CommandId } from "./fields";

/**
 * Poser son waypoint sur une case, l'y déplacer, ou le retirer (`null`). Il
 * ne coûte rien et se pose sur n'importe quelle case de la carte.
 */
export const SetWaypointDto = z.object({
  commandId: CommandId,
  position: z.object({ x: CellCoordinate, y: CellCoordinate }).nullable(),
});
export type SetWaypointDto = z.infer<typeof SetWaypointDto>;
