/**
 * La carte, vue par ce qui y calcule : une grille de cases, quelle que soit
 * leur forme. `MapGrid` est ce que le moteur, le contenu et le client
 * demandent à une grille ; `squareGrid` (cases carrées) et `hexGrid` (cases
 * hexagonales) y répondent chacune à sa façon.
 *
 * Deux repères, à ne pas confondre :
 *
 * - une **position** désigne une case de la carte : sa colonne `x` et sa
 *   ligne `y`. Les cases se rangent ligne par ligne dans toutes les grilles :
 *   l'index d'une case (`packIndex`) ne dépend pas de leur forme ;
 * - un **décalage** va d'une case à une autre. Son sens dépend de la grille :
 *   il ne s'ajoute à une position que par `translate`, jamais à la main.
 */

/**
 * Une position sur la carte (colonne, ligne), ou un décalage entre deux
 * cases, dans le repère de la grille.
 */
export interface CellOffset {
  readonly x: number;
  readonly y: number;
}

export interface GridBounds {
  readonly width: number;
  readonly height: number;
}

/** Packed row-major cell index: y * width + x. */
export type CellIndex = number;

export type GridKind = "square" | "hex";

/**
 * La forme des cases d'une grille : ce qui se dit d'une case et de ses
 * alentours sans connaître les dimensions de la carte. Le contenu (pouvoirs,
 * formes de naissance, règles d'évolution) s'écrit avec elle, une fois par
 * forme (`gridShapeOf`).
 */
export interface GridShape {
  readonly kind: GridKind;
  /**
   * Tours qui ramènent la grille sur elle-même, en degrés, sens horaire :
   * de quoi lire une forme dans tous les sens (`rotateOffset`). Une cellule,
   * elle, n'a pas de sens.
   */
  readonly rotations: ReadonlyArray<number>;
  /**
   * Décalages vers les voisines d'une case, ligne par ligne. L'ordre compte :
   * c'est celui dans lequel elles se visitent, et dans lequel les effets qui
   * les visent s'appliquent.
   */
  readonly neighborOffsets: ReadonlyArray<Readonly<CellOffset>>;
  /**
   * Décalages vers les cases « à côté » : celles qui partagent un bord avec
   * la case, en tournant dans le sens horaire depuis le haut. Sur une
   * grille carrée, les diagonales sont des voisines mais ne sont pas à côté.
   */
  readonly adjacentOffsets: ReadonlyArray<Readonly<CellOffset>>;

  /** Longueur d'un décalage, en pas d'une case à sa voisine. */
  offsetLength(offset: Readonly<CellOffset>): number;

  /**
   * Longueur d'un décalage, en pas d'une case à une case « à côté »
   * (`adjacentOffsets`) : c'est ainsi qu'un chemin se compte. Sur une grille
   * carrée, une diagonale vaut deux pas.
   */
  stepLength(offset: Readonly<CellOffset>): number;

  /**
   * Ligne droite de l'origine jusqu'à `offset`, extrémités comprises : une
   * suite de décalages dont chacun est « à côté » du précédent, longue de
   * `stepLength(offset) + 1`.
   *
   * La ligne se répète : celle de deux fois `offset` est celle d'`offset`,
   * suivie de la même repartie de son bout. Une ligne se prolonge donc sans
   * jamais changer ce qui est déjà tracé.
   */
  straightLine(offset: Readonly<CellOffset>): CellOffset[];

  /**
   * Décalage tourné de `degrees` dans le sens horaire. Un angle qui n'est pas
   * un tour de la grille (`rotations`) ne tourne rien.
   */
  rotateOffset(offset: Readonly<CellOffset>, degrees: number): CellOffset;
}

/**
 * Ce qu'une grille sait faire : la forme de ses cases, et ce qui dépend de
 * ses dimensions. Une implémentation ne garde aucun état de partie : c'est de
 * la géométrie.
 */
export interface MapGrid extends GridShape, GridBounds {
  contains(x: number, y: number): boolean;
  indexOf(x: number, y: number): CellIndex;
  positionOf(index: CellIndex): CellOffset;

  /**
   * Case atteinte depuis `position` par `offset`. Elle peut tomber hors de la
   * carte : à l'appelant de le vérifier (`contains`).
   */
  translate(
    position: Readonly<CellOffset>,
    offset: Readonly<CellOffset>,
  ): CellOffset;

  /** Voisines de la case qui sont sur la carte, dans l'ordre de `neighborOffsets`. */
  forEachNeighborIndex(
    index: CellIndex,
    visitor: (neighborIndex: CellIndex) => void,
  ): void;

  /** Nombre de pas, de voisine en voisine, entre deux positions. */
  distance(a: Readonly<CellOffset>, b: Readonly<CellOffset>): number;

  /** Décalage qui mène de `from` à `to` : l'inverse de `translate`. */
  offsetBetween(
    from: Readonly<CellOffset>,
    to: Readonly<CellOffset>,
  ): CellOffset;

  /**
   * Ligne droite de `from` à `to`, extrémités comprises, de case « à côté »
   * en case « à côté » (`straightLine`). Elle ignore ce qui occupe la carte,
   * et peut frôler l'extérieur au bord d'une grille dont les lignes sont
   * décalées : à l'appelant de le vérifier (`contains`).
   */
  findStraightPath(
    from: Readonly<CellOffset>,
    to: Readonly<CellOffset>,
  ): CellOffset[];

  /**
   * Plus court chemin de `from` à `to` qui contourne les cases que
   * `isBlocked` refuse, extrémités comprises, de case « à côté » en case « à
   * côté » ; vide s'il n'y en a aucun. La case de départ n'est jamais un
   * obstacle : on en part. La grille ne sait rien de ce qui occupe la carte,
   * c'est l'appelant qui le lui dit.
   */
  findContourningPath(
    from: Readonly<CellOffset>,
    to: Readonly<CellOffset>,
    isBlocked: (index: CellIndex) => boolean,
  ): CellOffset[];

  /**
   * Cases de la carte à `range` au plus de (x, y), elle comprise
   * (`distance`), ligne par ligne.
   */
  forEachIndexWithinRange(
    x: number,
    y: number,
    range: number,
    visitor: (index: CellIndex) => void,
  ): void;
}

// ---------------------------------------------------------------------------
// Rangement des cases : le même pour toutes les grilles.

export function packIndex(x: number, y: number, width: number): CellIndex {
  return y * width + x;
}

export function unpackIndex(index: CellIndex, width: number): CellOffset {
  return { x: index % width, y: Math.floor(index / width) };
}

export function isInBounds(x: number, y: number, bounds: GridBounds): boolean {
  return x >= 0 && x < bounds.width && y >= 0 && y < bounds.height;
}

// ---------------------------------------------------------------------------
// Ce qui se déduit d'une grille, sans dépendre de sa forme.

/** Le décalage qui ramène d'où `offset` est parti. */
export function oppositeOffset(offset: Readonly<CellOffset>): CellOffset {
  return { x: -offset.x + 0, y: -offset.y + 0 };
}

/** `offset` répété `times` fois : un décalage se multiplie dans toute grille. */
export function scaleOffset(
  offset: Readonly<CellOffset>,
  times: number,
): CellOffset {
  return { x: offset.x * times + 0, y: offset.y * times + 0 };
}

function assertRange(range: number): void {
  if (!Number.isSafeInteger(range) || range < 0) {
    throw new RangeError("range must be a non-negative integer");
  }
}

/**
 * Cases en étoile autour d'une origine : un bras par case « à côté »
 * (`adjacentOffsets`), chacun long de `range` cases, de la plus proche à la
 * plus lointaine. Sur une grille carrée, c'est une croix. L'origine n'en fait
 * pas partie.
 */
export function starOffsets(
  shape: Pick<GridShape, "adjacentOffsets">,
  range: number,
): ReadonlyArray<Readonly<CellOffset>> {
  assertRange(range);
  const offsets: CellOffset[] = [];
  for (const direction of shape.adjacentOffsets) {
    for (let distance = 1; distance <= range; distance++) {
      offsets.push(Object.freeze(scaleOffset(direction, distance)));
    }
  }
  return Object.freeze(offsets);
}

/**
 * Toutes les cases à `range` pas au plus d'une origine (`offsetLength`),
 * ligne par ligne. L'origine n'en fait pas partie.
 */
export function rangeOffsets(
  shape: Pick<GridShape, "offsetLength">,
  range: number,
): ReadonlyArray<Readonly<CellOffset>> {
  assertRange(range);
  const offsets: CellOffset[] = [];
  for (let y = -range; y <= range; y++) {
    for (let x = -range; x <= range; x++) {
      const length = shape.offsetLength({ x, y });
      if (length > 0 && length <= range) offsets.push(Object.freeze({ x, y }));
    }
  }
  return Object.freeze(offsets);
}
