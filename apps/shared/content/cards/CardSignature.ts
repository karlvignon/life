import { ESSENCE_DEFINITIONS } from "./Card.catalog";
import type { CustomCardCellDraft } from "./CustomCard";

/**
 * Signature d'une carte dessinée : la même pour deux cartes qui posent les
 * mêmes cellules — même motif, mêmes essences, mêmes pouvoirs. Ni le nom, ni
 * l'identifiant, ni la place du dessin dans la grille de création n'y
 * entrent ; un dessin tourné est une autre carte.
 *
 * Ce n'est pas un secret : seulement de quoi reconnaître deux cartes
 * identiques sans comparer leurs dessins (cyrb53).
 */
export function cardSignature(
  cells: ReadonlyArray<CustomCardCellDraft>,
): string {
  const minX = Math.min(...cells.map(({ x }) => x));
  const minY = Math.min(...cells.map(({ y }) => y));
  const canonical = cells
    .map(({ x, y, familyId, essenceId, powerIds = [] }) => ({
      x: x - minX,
      y: y - minY,
      familyId,
      // L'essence type d'une famille se dit aussi en ne disant rien.
      essenceId:
        essenceId === familyEssenceIdOf(familyId) ? "" : (essenceId ?? ""),
      powerIds: [...new Set(powerIds)].sort(),
    }))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  return digest(JSON.stringify(canonical));
}

function familyEssenceIdOf(familyId: string): string | undefined {
  return ESSENCE_DEFINITIONS.find(({ id }) => id === familyId)
    ?.defaultEssenceId;
}

function digest(text: string): string {
  let high = 0xdeadbeef;
  let low = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    high = Math.imul(high ^ code, 2654435761);
    low = Math.imul(low ^ code, 1597334677);
  }
  high =
    Math.imul(high ^ (high >>> 16), 2246822507) ^
    Math.imul(low ^ (low >>> 13), 3266489909);
  low =
    Math.imul(low ^ (low >>> 16), 2246822507) ^
    Math.imul(high ^ (high >>> 13), 3266489909);
  return (
    (low >>> 0).toString(16).padStart(8, "0") +
    (high >>> 0).toString(16).padStart(8, "0")
  );
}
