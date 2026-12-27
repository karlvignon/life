import type { CellOffset } from "@/shared/content/map/grid";
import type { PlayerId } from "@/shared/content/players";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { WaypointVisualState } from "../Types/Waypoint.type";

/**
 * Waypoints reçus du serveur : le pendant de `board.waypoints` côté moteur.
 * Le serveur ne donne à un client que celui du joueur qu'il incarne ; aucune
 * règle ne tourne ici, poser et retirer se demandent au serveur.
 */
export interface Waypoints {
  /** La case visée par chaque joueur dont le waypoint est connu et posé. */
  readonly byPlayer: Map<PlayerId, Readonly<CellOffset>>;
  /** Incrémenté à chaque waypoint posé, déplacé ou retiré. */
  revision: number;
}

export const WaypointsResource = defineResource<Waypoints>("map.waypoints");

export function emptyWaypoints(): Waypoints {
  return { byPlayer: new Map(), revision: 0 };
}

/** Le waypoint à dessiner : celui du joueur qui tient la souris. */
export interface WaypointExtraction {
  marker: Readonly<WaypointVisualState> | null;
  /** Incrémenté à chaque changement de `marker`. */
  revision: number;
  /** Ce dont le marqueur a été extrait ; vide tant que rien ne l'a été. */
  sourceKey: string;
}

export const WaypointExtractionResource = defineResource<WaypointExtraction>(
  "map.waypoint-extraction",
);

export function emptyWaypointExtraction(): WaypointExtraction {
  return { marker: null, revision: 0, sourceKey: "" };
}
