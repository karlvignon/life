import type { EssenceId } from "@/shared/contracts/Essence";
import type { ModifierDefinition } from "@/shared/contracts/Modifier";

/**
 * Modificateur actif : posé par un effet, il garde sa provenance. Données
 * pures, sérialisables telles quelles.
 */
export interface ActiveModifierRecord extends ModifierDefinition {
  /** Nom donné par l'effet qui l'a posé : sert à le retirer. */
  readonly key: string;
  readonly sourceLifeId: string;
  /** Auteur du modificateur au moment de sa création, pour l'affichage. */
  readonly sourceEssenceId: EssenceId;
  readonly sourceX: number;
  readonly sourceY: number;
}

/**
 * Ce qui porte un modificateur actif. Une cellule est désignée par son
 * `lifeId`, stable d'une machine à l'autre, jamais par son entité.
 */
export type ModifierTarget =
  | { readonly kind: "tile"; readonly x: number; readonly y: number }
  | { readonly kind: "cell"; readonly lifeId: string };

/** Durée de vie d'un modificateur actif, fixée quand il est posé. */
export interface ModifierPlacement {
  /** Dernier cycle où il agit ; `null` ou absent : pas d'échéance. */
  readonly expiresAfterCycle?: number | null;
  /** Cellule source dont la mort le retire. */
  readonly sourceLifeId?: string;
}

/** Modificateur actif tel qu'il est stocké : l'unité de sérialisation. */
export interface ActiveModifierEntry {
  /** Rang de pose, unique dans le store. */
  readonly id: number;
  readonly target: ModifierTarget;
  readonly modifier: ActiveModifierRecord;
  readonly expiresAfterCycle: number | null;
  readonly boundToSourceLifeId: string | null;
}
