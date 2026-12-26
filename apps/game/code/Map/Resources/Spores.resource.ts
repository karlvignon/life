import type { CellIndex } from "@/server/src/content/grid";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { SporeRecord, SporesSnapshot } from "../Types/Spore.type";

/**
 * Spores de la carte, reçus du serveur : le pendant de `board.spores` côté
 * moteur. Aucune règle ne tourne ici : dépôt, germination et effacement sont
 * décidés par le serveur.
 */
export interface Spores {
  /** Par index de case (`packIndex`). */
  readonly byIndex: Map<CellIndex, SporeRecord>;
  /** Incrémenté à chaque spore apparu, remplacé ou disparu. */
  revision: number;
}

export const SporesResource = defineResource<Spores>("map.spores");

export function emptySpores(): Spores {
  return { byIndex: new Map(), revision: 0 };
}

/** Spores à dessiner, extraits de `SporesResource`. */
export interface SporesExtraction {
  snapshot: Readonly<SporesSnapshot>;
  /** Incrémenté à chaque remplacement du snapshot. */
  revision: number;
  /** Ce dont le snapshot a été extrait ; vide tant que rien ne l'a été. */
  sourceKey: string;
}

export const SporesExtractionResource = defineResource<SporesExtraction>(
  "map.spores-extraction",
);

export function emptySporesExtraction(): SporesExtraction {
  return { snapshot: { spores: [] }, revision: 0, sourceKey: "" };
}
