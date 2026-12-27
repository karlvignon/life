import type { CellOffset } from "@/shared/content/map/grid";
import type { PlayerId } from "@/shared/content/players";

/**
 * Le waypoint d'un joueur, tel que l'autorité l'envoie : la case qu'il vise,
 * ou `null` s'il n'en a pas posé. Un waypoint est privé : un client ne reçoit
 * que celui du joueur qu'il incarne.
 */
export interface WaypointReplica {
  readonly playerId: PlayerId;
  readonly position: Readonly<CellOffset> | null;
}

/** Le waypoint à dessiner : aucune référence au monde ECS côté rendu. */
export interface WaypointVisualState {
  readonly x: number;
  readonly y: number;
  readonly color: number;
}
