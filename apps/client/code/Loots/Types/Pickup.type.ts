import type { PickupKind } from "@/shared/content/loots";
import type { CellIndex } from "@/shared/content/map/grid";

/** Un pickup de la carte, tel que l'autorité l'envoie. Il n'est à personne. */
export interface PickupRecord {
  readonly x: number;
  readonly y: number;
  readonly kind: PickupKind;
}

/** Pickups apparus, et cases qui n'en portent plus. */
export interface PickupChanges {
  readonly upserts: ReadonlyArray<PickupRecord>;
  /** Index (`packIndex`) des cases dont le pickup a disparu. */
  readonly removed: ReadonlyArray<CellIndex>;
}

/** Les pickups à dessiner : aucune référence au monde ECS côté rendu. */
export interface PickupsSnapshot {
  readonly pickups: ReadonlyArray<PickupRecord>;
}
