import { packIndex } from "@/shared/content/map/grid";
import { CellGridResource } from "../../Core/Contracts/Cell.contract";
import type { World } from "../../Core/ECS/World";
import { PickupsResource } from "../Resources/Pickups.resource";
import type { PickupChanges, PickupRecord } from "../Types/Pickup.type";

/**
 * Réplication des pickups : ce que le client refait de ceux de la carte reçue
 * du serveur. Un pickup voyage en entier (`PickupRecord`) ; une case qui n'en
 * porte plus, par son index.
 */

/** Remplace tous les pickups d'une réplique par ceux de l'autorité. */
export function restorePickups(
  world: World,
  pickups: ReadonlyArray<PickupRecord>,
): void {
  const store = world.resources.get(PickupsResource);
  if (store.byIndex.size === 0 && pickups.length === 0) return;
  const { width } = world.resources.get(CellGridResource);
  store.byIndex.clear();
  for (const pickup of pickups) {
    store.byIndex.set(packIndex(pickup.x, pickup.y, width), pickup);
  }
  store.revision++;
}

/** Applique à une réplique les pickups apparus et disparus chez l'autorité. */
export function applyPickupChanges(
  world: World,
  { upserts, removed }: PickupChanges,
): void {
  if (upserts.length === 0 && removed.length === 0) return;
  const store = world.resources.get(PickupsResource);
  const { width } = world.resources.get(CellGridResource);
  let changed = upserts.length > 0;
  for (const index of removed) {
    if (store.byIndex.delete(index)) changed = true;
  }
  for (const pickup of upserts) {
    store.byIndex.set(packIndex(pickup.x, pickup.y, width), pickup);
  }
  if (changed) store.revision++;
}
