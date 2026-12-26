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

/** Capture d'une cellule capturable (`cell.capturable`). */
export interface TileInfoCaptureView {
  /** Cycles de suite déjà tenus par celui qui remplit la condition. */
  readonly cycles: number;
  /** Cycles de suite qu'il faut tenir. */
  readonly required: number;
  /** Joueur qui remplit la condition ; null : personne en ce moment. */
  readonly playerId: string | null;
}

export interface TileInfoCellView {
  readonly essenceName: string;
  readonly essenceColor: number;
  readonly life: number;
  readonly maximumLife: number;
  /** null pour une cellule que personne ne tient. */
  readonly playerId: string | null;
  /** null pour une cellule qui ne se capture pas. */
  readonly capture: Readonly<TileInfoCaptureView> | null;
}

/** Données prêtes à afficher pour la case survolée. */
export interface TileInfoView {
  readonly x: number;
  readonly y: number;
  /** null pour une case vide. */
  readonly cell: Readonly<TileInfoCellView> | null;
  readonly modifiers: ReadonlyArray<Readonly<TileInfoModifierView>>;
}
