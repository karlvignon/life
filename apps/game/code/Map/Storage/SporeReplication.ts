import { CellGridResource } from "../../Core/Contracts/Cell.contract";
import type { World } from "../../Core/ECS/World";
import { SporesResource } from "../Resources/Spores.resource";
import { packIndex } from "../Types/Grid.type";
import type { SporeChanges, SporeRecord } from "../Types/Spore.type";

/**
 * Réplication des spores : ce que le client refait de ceux de la carte reçue
 * du serveur. Un spore voyage en entier (`SporeRecord`) ; une case qui n'en
 * porte plus, par son index.
 */

/** Remplace tous les spores d'une réplique par ceux de l'autorité. */
export function restoreSpores(
  world: World,
  spores: ReadonlyArray<SporeRecord>,
): void {
  const store = world.resources.get(SporesResource);
  if (store.byIndex.size === 0 && spores.length === 0) return;
  const { width } = world.resources.get(CellGridResource);
  store.byIndex.clear();
  for (const spore of spores) {
    store.byIndex.set(packIndex(spore.x, spore.y, width), spore);
  }
  store.revision++;
}

/**
 * Applique à une réplique les dépôts et les disparitions décidés par
 * l'autorité. Aucune règle n'est rejouée : une cellule posée sur un spore
 * l'efface chez l'autorité, et c'est elle qui l'annonce.
 */
export function applySporeChanges(
  world: World,
  { upserts, removed }: SporeChanges,
): void {
  if (upserts.length === 0 && removed.length === 0) return;
  const store = world.resources.get(SporesResource);
  const { width } = world.resources.get(CellGridResource);
  let changed = false;
  for (const index of removed) {
    if (store.byIndex.delete(index)) changed = true;
  }
  for (const spore of upserts) {
    store.byIndex.set(packIndex(spore.x, spore.y, width), spore);
    changed = true;
  }
  if (changed) store.revision++;
}
