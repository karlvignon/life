import type { HitTarget } from "./Platform";

/** Vrai si `target` est une racine d'interface ou l'un de ses descendants. */
export function isInsideUiLayer(
  target: HitTarget | null,
  uiLayers: ReadonlySet<HitTarget>,
): boolean {
  for (let node = target; node; node = node.parent ?? null) {
    if (uiLayers.has(node)) return true;
  }
  return false;
}
