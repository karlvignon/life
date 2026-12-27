import type {
  CellOffset,
  GridBounds,
  GridKind,
} from "@/shared/content/map/grid";

/**
 * La carte, vue par ce qui la dessine et la vise : où tombe une case à
 * l'écran, quelle forme elle a, quelle case est sous un point. `MapDisplay`
 * est le pendant, en pixels, de `MapGrid` (`apps/shared/content/map/grid.ts`) :
 * `squareDisplay` et `hexDisplay` y répondent, `createMapDisplay` choisit.
 *
 * De la géométrie seule : ni Pixi, ni état de partie. Les pixels sont ceux
 * du repère de la carte, à l'échelle 1, origine au coin haut-gauche de la
 * carte ; la caméra les place ensuite à l'écran.
 */

export interface DisplayPoint {
  readonly x: number;
  readonly y: number;
}

export interface DisplaySize {
  readonly width: number;
  readonly height: number;
}

export interface DisplayRect extends DisplayPoint, DisplaySize {}

/**
 * Sommets d'un polygone ou d'une ligne brisée, à plat : `x0, y0, x1, y1, …`.
 * C'est la forme que prend `Graphics.poly`.
 */
export type DisplayPath = number[];

export interface MapDisplay {
  readonly kind: GridKind;
  /**
   * Distance en pixels entre deux bords opposés d'une case : le côté d'une
   * case carrée, la largeur d'une case hexagonale.
   */
  readonly cellSize: number;
  /**
   * Pas en pixels d'une colonne à la suivante (`x`) et d'une ligne à la
   * suivante (`y`). La caméra, dont le point visé se compte en cases, s'en
   * sert pour passer aux pixels.
   */
  readonly pitch: DisplayPoint;

  /** Centre de la case (colonne, ligne). */
  cellCenter(x: number, y: number): DisplayPoint;

  /**
   * Déplacement en pixels que fait un décalage (repère de la grille :
   * `MapGrid.translate`). Linéaire : le centre de la case atteinte par un
   * décalage est le centre de la case de départ plus ce vecteur. Sert aussi
   * à dessiner un motif hors de la carte, autour d'un point quelconque.
   */
  offsetVector(offset: Readonly<CellOffset>): DisplayPoint;

  /**
   * Case sous un point. Elle peut tomber hors de la carte : à l'appelant de
   * le vérifier.
   */
  cellAt(worldX: number, worldY: number): CellOffset;

  /**
   * Contour d'une case centrée sur ce point, dans le sens horaire. Chaque
   * bord est rentré de `inset` pixels : la case rétrécit sans se déformer.
   */
  outline(centerX: number, centerY: number, inset?: number): DisplayPath;

  /** Contour de la case (colonne, ligne) : `outline` autour de son centre. */
  cellOutline(x: number, y: number, inset?: number): DisplayPath;

  /**
   * Rectangle qui contient le bloc de `columns` × `rows` cases dont la case
   * (x, y) est le coin haut-gauche.
   */
  cellsRect(x: number, y: number, columns: number, rows: number): DisplayRect;

  /** Taille en pixels d'une carte de ces dimensions. */
  mapSize(bounds: GridBounds): DisplaySize;

  /** Polygones qui, remplis, couvrent toutes les cases de la carte. */
  mapFill(bounds: GridBounds): DisplayPath[];

  /** Lignes brisées du quadrillage : les bords de toutes les cases. */
  gridLines(bounds: GridBounds): DisplayPath[];

  /**
   * Direction à l'écran, de longueur 1, de la case « devant » une cellule
   * tournée de `rotation` degrés (`GridShape.forward`).
   */
  forwardVector(rotation: number): DisplayPoint;
}

/** Vecteur de longueur 1 dans la direction de `vector` ; nul s'il est nul. */
export function normalize(vector: DisplayPoint): DisplayPoint {
  const length = Math.hypot(vector.x, vector.y);
  return length === 0
    ? { x: 0, y: 0 }
    : { x: vector.x / length, y: vector.y / length };
}

/** Plus petit rectangle qui contient tous les sommets de ces tracés. */
export function pathBounds(...paths: ReadonlyArray<number>[]): DisplayRect {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const path of paths) {
    for (let index = 0; index + 1 < path.length; index += 2) {
      left = Math.min(left, path[index]!);
      right = Math.max(right, path[index]!);
      top = Math.min(top, path[index + 1]!);
      bottom = Math.max(bottom, path[index + 1]!);
    }
  }
  if (left > right) return { x: 0, y: 0, width: 0, height: 0 };
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Rectangle qui contient les cases d'un motif : celles atteintes par ces
 * décalages depuis une case centrée sur l'origine (0, 0). Sert à cadrer un
 * motif dessiné hors de la carte.
 */
export function offsetsExtent(
  display: MapDisplay,
  offsets: ReadonlyArray<Readonly<CellOffset>>,
): DisplayRect {
  return pathBounds(
    ...offsets.map((offset) => {
      const { x, y } = display.offsetVector(offset);
      return display.outline(x, y);
    }),
  );
}

/**
 * Coupe un polygone convexe par l'horizontale `y` : ce qui est au-dessus
 * (vers le haut de l'écran) et ce qui est au-dessous. Une part vide est un
 * tracé vide.
 */
export function splitAtHeight(
  polygon: ReadonlyArray<number>,
  y: number,
): { above: DisplayPath; below: DisplayPath } {
  const { y: top, height } = pathBounds(polygon);
  if (!(y > top)) return { above: [], below: [...polygon] };
  if (!(y < top + height)) return { above: [...polygon], below: [] };

  const above: DisplayPath = [];
  const below: DisplayPath = [];
  const count = polygon.length / 2;
  for (let index = 0; index < count; index++) {
    const fromX = polygon[index * 2]!;
    const fromY = polygon[index * 2 + 1]!;
    const toX = polygon[((index + 1) % count) * 2]!;
    const toY = polygon[((index + 1) % count) * 2 + 1]!;
    // Un sommet sur la coupe appartient aux deux parts.
    if (fromY <= y) above.push(fromX, fromY);
    if (fromY >= y) below.push(fromX, fromY);
    if ((fromY < y && toY > y) || (fromY > y && toY < y)) {
      const crossX = fromX + ((toX - fromX) * (y - fromY)) / (toY - fromY);
      above.push(crossX, y);
      below.push(crossX, y);
    }
  }
  return { above, below };
}
