import type { Loot, PickupKind } from "@/shared/content/loots";
import type { CellIndex } from "@/shared/content/map/grid";
import type { PlayerId } from "@/shared/content/players";
import { variationTarget } from "../weather/weather";

/**
 * Pickup posé sur une case vide, à personne. Il ne connaît pas son loot :
 * celui-ci se tire dans le LootPool de qui le ramasse, à ce moment-là.
 */
export interface PickupState {
  readonly kind: PickupKind;
}

export interface LootsState {
  /**
   * Pickups par index de case, dans l'ordre de leur pose : c'est celui où
   * ils se ramassent. Une couche à part : un pickup ne gêne ni une cellule
   * ni un spore. Une case qui reçoit une cellule perd le sien au même pas
   * (`pickupSystem`).
   */
  pickups: Map<CellIndex, PickupState>;
  /** Cases dont le pickup est apparu ou a disparu depuis la dernière lecture. */
  touchedPickups: Set<CellIndex>;
  /** LootPool de chaque joueur : ce que ses pickups peuvent encore lui donner. */
  pools: Map<PlayerId, ReadonlyArray<Loot>>;
  /**
   * Graine des tirages, donnée avec la disposition de départ ; `null` pour
   * une partie sans pickup : il n'en apparaît jamais.
   */
  seed: number | null;
  /** Tirages déjà faits : le rang du prochain. */
  draws: number;
}

export function createLoots(): LootsState {
  return {
    pickups: new Map(),
    touchedPickups: new Set(),
    pools: new Map(),
    seed: null,
    draws: 0,
  };
}

/** Pose un pickup sur la case ; remplace celui qui s'y trouvait. */
export function placePickup(
  loots: LootsState,
  index: CellIndex,
  kind: PickupKind,
): void {
  loots.pickups.set(index, { kind });
  loots.touchedPickups.add(index);
}

/** Retire le pickup de la case ; retourne faux si elle n'en portait pas. */
export function removePickup(loots: LootsState, index: CellIndex): boolean {
  if (!loots.pickups.delete(index)) return false;
  loots.touchedPickups.add(index);
  return true;
}

/** Plus aucun pickup sur la carte. Les LootPools ne changent pas. */
export function clearPickups(loots: LootsState): void {
  for (const index of loots.pickups.keys()) loots.touchedPickups.add(index);
  loots.pickups.clear();
}

/** Loots qu'un joueur peut encore gagner. */
export function lootPoolOf(
  loots: Readonly<LootsState>,
  playerId: PlayerId,
): ReadonlyArray<Loot> {
  return loots.pools.get(playerId) ?? [];
}

/**
 * Tirage suivant de la partie : un rang parmi `count`. Déduit de la graine et
 * du nombre de tirages déjà faits : la même partie tire toujours pareil.
 */
export function drawIndex(loots: LootsState, count: number): number {
  loots.draws += 1;
  const value = variationTarget(loots.draws, loots.seed ?? 0);
  // `variationTarget` peut valoir exactement 1.
  return Math.min(count - 1, Math.floor(value * count));
}
