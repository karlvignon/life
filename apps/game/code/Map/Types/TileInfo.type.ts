export interface TileInfoModifierView {
  readonly property: "degrees" | "windStrength";
  readonly mode: "absolute" | "proportional";
  readonly value: number;
  readonly sourceName: string;
  readonly sourceX: number;
  readonly sourceY: number;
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
