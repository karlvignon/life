import type { CellIndex } from "@/shared/content/map/grid";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { PickupRecord, PickupsSnapshot } from "../Types/Pickup.type";

/**
 * Pickups de la carte, reçus du serveur : le pendant de `loots.pickups` côté
 * moteur. Aucune règle ne tourne ici : apparition, ramassage et destruction
 * sont décidés par le serveur.
 */
export interface Pickups {
  /** Par index de case (`packIndex`). */
  readonly byIndex: Map<CellIndex, PickupRecord>;
  /** Incrémenté à chaque pickup apparu ou disparu. */
  revision: number;
}

export const PickupsResource = defineResource<Pickups>("loots.pickups");

export function emptyPickups(): Pickups {
  return { byIndex: new Map(), revision: 0 };
}

/** Pickups à dessiner, extraits de `PickupsResource`. */
export interface PickupsExtraction {
  snapshot: Readonly<PickupsSnapshot>;
  /** Révision des pickups dont le snapshot a été extrait. */
  revision: number;
}

export const PickupsExtractionResource = defineResource<PickupsExtraction>(
  "loots.pickups-extraction",
);

export function emptyPickupsExtraction(): PickupsExtraction {
  return { snapshot: { pickups: [] }, revision: 0 };
}
