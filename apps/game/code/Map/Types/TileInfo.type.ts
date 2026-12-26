import type { ModifiableAttributeId } from "@/server/src/content/attributes";
import type { ModifierOperation } from "@/server/src/content/modifiers";

export interface TileInfoModifierView {
  /** Nom donné par l'effet qui l'a posé ; null pour un modificateur inné. */
  readonly name: string | null;
  readonly attribute: ModifiableAttributeId;
  readonly operation: ModifierOperation;
  readonly value: number;
  readonly sourceName: string;
  readonly sourceX: number;
  readonly sourceY: number;
  /** Cycles pendant lesquels il agit encore, celui-ci compris ; null : sans échéance. */
  readonly remainingCycles: number | null;
}

export interface TileInfoCellView {
  readonly essenceName: string;
  readonly essenceColor: number;
  readonly life: number;
  readonly maximumLife: number;
  readonly playerId: string;
}

/** Données prêtes à afficher pour la case survolée. */
export interface TileInfoView {
  readonly x: number;
  readonly y: number;
  /** null pour une case vide. */
  readonly cell: Readonly<TileInfoCellView> | null;
  readonly modifiers: ReadonlyArray<Readonly<TileInfoModifierView>>;
}
