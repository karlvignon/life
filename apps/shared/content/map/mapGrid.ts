import type {
  GridBounds,
  GridKind,
  GridRotation,
  GridShape,
  MapGrid,
} from "./grid";
import { HEX_SHAPE, hexGrid } from "./hexGrid";
import { SQUARE_SHAPE, squareGrid } from "./squareGrid";

/**
 * La carte d'une partie : ses dimensions en cases, fixes et indépendantes de
 * la fenêtre, et la forme de ses cases.
 */
export interface MapGridConfig {
  gridWidth?: number;
  gridHeight?: number;
  /** Forme des cases ; carrées par défaut. */
  gridKind?: GridKind;
}

export const DEFAULT_GRID_KIND: GridKind = "square";

/**
 * Les grilles qu'une partie peut prendre. En ajouter une : son fichier, qui
 * répond à `MapGrid`, et sa ligne ici.
 */
const MAP_GRIDS: Readonly<
  Record<GridKind, (bounds: GridBounds) => MapGrid<GridRotation>>
> = Object.freeze({ square: squareGrid, hex: hexGrid });

export const GRID_KINDS: ReadonlyArray<GridKind> = Object.freeze(
  Object.keys(MAP_GRIDS) as GridKind[],
);

/** Nom de chaque type de grille, tel qu'un formulaire le montre. */
export const GRID_KIND_LABELS: Readonly<Record<GridKind, string>> =
  Object.freeze({ square: "Square", hex: "Hex" });

export function isGridKind(value: unknown): value is GridKind {
  return (GRID_KINDS as ReadonlyArray<unknown>).includes(value);
}

const GRID_SHAPES: Readonly<Record<GridKind, GridShape>> = Object.freeze({
  square: SQUARE_SHAPE,
  hex: HEX_SHAPE,
});

/** La forme des cases de ce type de grille. */
export function gridShapeOf(kind: GridKind): GridShape {
  return GRID_SHAPES[kind];
}

/**
 * Un contenu qui dépend de la forme des cases : écrit une fois avec la forme
 * (`build`), il se lit pour chaque type de grille. Construit à la première
 * demande, puis toujours le même objet.
 */
export function byGridKind<T>(
  build: (shape: GridShape) => T,
): (kind: GridKind) => T {
  const built = new Map<GridKind, T>();
  return (kind) => {
    if (!built.has(kind)) built.set(kind, build(gridShapeOf(kind)));
    return built.get(kind)!;
  };
}

/** La grille de cette forme et de ces dimensions. */
export function createMapGrid(
  kind: GridKind,
  bounds: GridBounds,
): MapGrid<GridRotation> {
  return MAP_GRIDS[kind](bounds);
}

export const DEFAULT_GRID_WIDTH = 100;
export const DEFAULT_GRID_HEIGHT = 100;
