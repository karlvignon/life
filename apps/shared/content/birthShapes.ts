import type { CellOffset, GridKind } from "./map/grid";

/** Une forme de naissance, telle qu'elle se dessine sur un type de grille. */
export interface BirthShapeForm {
  /** Nom court affiché dans le sélecteur de forme. */
  readonly label: string;
  /** Décrit la pose des parents dans le texte de règle des cartes. */
  readonly parentsText: string;
  /** Positions des parents, relatives à la case à naître. */
  readonly offsets: ReadonlyArray<Readonly<CellOffset>>;
}

/**
 * Une forme de naissance : la même règle (« ces parents, tous présents, font
 * naître une cellule »), dessinée pour chaque type de grille.
 *
 * Le dessin n'est qu'un de ses sens : la forme vaut dans tous ceux de la
 * grille.
 */
export type BirthShapeDefinition = Readonly<Record<GridKind, BirthShapeForm>>;

/**
 * Trois des six voisines, une sur deux. Tournée d'un cran, c'est l'autre
 * triangle : une forme valant dans tous les sens, il n'y en a qu'un.
 */
const HEX_TRIANGLE = {
  label: "Triangle",
  parentsText: "les 3 parents en triangle",
  offsets: [
    { x: 0, y: -1 },
    { x: 1, y: 0 },
    { x: -1, y: 1 },
  ],
} as const satisfies BirthShapeForm;

/**
 * Formes de naissance disponibles. En ajouter une ici suffit à la proposer.
 *
 * Sur une grille carrée, `cross` et `diagonal` se partagent les huit voisines
 * de `ring`. Sur une grille hexagonale, toutes deux sont le même triangle.
 */
export const BIRTH_SHAPES = {
  cross: {
    square: {
      label: "Cross",
      parentsText: "les 4 parents en croix",
      offsets: [
        { x: 0, y: -1 },
        { x: -1, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
      ],
    },
    hex: HEX_TRIANGLE,
  },
  ring: {
    square: {
      label: "Ring",
      parentsText: "les 8 parents en anneau",
      offsets: [
        { x: -1, y: -1 },
        { x: 0, y: -1 },
        { x: 1, y: -1 },
        { x: -1, y: 0 },
        { x: 1, y: 0 },
        { x: -1, y: 1 },
        { x: 0, y: 1 },
        { x: 1, y: 1 },
      ],
    },
    hex: {
      label: "Ring",
      parentsText: "les 6 parents en anneau",
      offsets: [
        { x: 0, y: -1 },
        { x: 1, y: -1 },
        { x: -1, y: 0 },
        { x: 1, y: 0 },
        { x: -1, y: 1 },
        { x: 0, y: 1 },
      ],
    },
  },
  diagonal: {
    square: {
      label: "Diagonal",
      parentsText: "les 4 parents en diagonale",
      offsets: [
        { x: -1, y: -1 },
        { x: 1, y: -1 },
        { x: -1, y: 1 },
        { x: 1, y: 1 },
      ],
    },
    hex: HEX_TRIANGLE,
  },
} as const satisfies Record<string, BirthShapeDefinition>;

export type BirthShapeId = keyof typeof BIRTH_SHAPES;

/**
 * Forme de naissance de chaque famille au lancement d'une partie. La partie
 * en cours garde la sienne dans `GameBalance`, où elle peut changer. Les
 * arbres n'en suivent aucune : ils font des rejetons (`evolution.sapling`).
 */
export const DEFAULT_FAMILY_BIRTH_SHAPE = {
  mushroom: "cross",
  flora: "ring",
} as const satisfies Record<string, BirthShapeId>;

/** Famille dont les naissances suivent une forme. */
export type BirthFamilyId = keyof typeof DEFAULT_FAMILY_BIRTH_SHAPE;

/** Forme attribuée à tout ou partie des familles. */
export type BirthShapeAssignments = Readonly<
  Partial<Record<BirthFamilyId, BirthShapeId>>
>;

export const BIRTH_SHAPE_IDS = Object.freeze(
  Object.keys(BIRTH_SHAPES) as BirthShapeId[],
);

export const BIRTH_FAMILY_IDS = Object.freeze(
  Object.keys(DEFAULT_FAMILY_BIRTH_SHAPE) as BirthFamilyId[],
);

export function isBirthShapeId(value: string): value is BirthShapeId {
  return (BIRTH_SHAPE_IDS as ReadonlyArray<string>).includes(value);
}

export function isBirthFamilyId(value: string): value is BirthFamilyId {
  return (BIRTH_FAMILY_IDS as ReadonlyArray<string>).includes(value);
}

/** Forme de lancement d'une famille, ou undefined si elle n'en suit aucune. */
export function defaultBirthShapeOf(
  familyId: string,
): BirthShapeId | undefined {
  return isBirthFamilyId(familyId)
    ? DEFAULT_FAMILY_BIRTH_SHAPE[familyId]
    : undefined;
}

/** Identifiant du comportement d'évolution qui applique une forme. */
export function birthShapeBehaviorId(shapeId: BirthShapeId): string {
  return `${shapeId}-birth`;
}

export interface BirthShapeLayout {
  readonly width: number;
  readonly height: number;
  readonly parents: ReadonlyArray<Readonly<CellOffset>>;
  readonly birth: Readonly<CellOffset>;
}

/** Cette forme, telle qu'elle se dessine sur ce type de grille. */
export function birthShapeForm(
  shapeId: BirthShapeId,
  gridKind: GridKind,
): BirthShapeForm {
  return BIRTH_SHAPES[shapeId][gridKind];
}

/**
 * Forme ramenée dans le repère des motifs de carte : origine au coin
 * haut-gauche du cadre qui contient les parents et la case à naître.
 */
export function layoutBirthShape(
  shapeId: BirthShapeId,
  gridKind: GridKind,
): BirthShapeLayout {
  const { offsets } = birthShapeForm(shapeId, gridKind);
  const xs = [0, ...offsets.map(({ x }) => x)];
  const ys = [0, ...offsets.map(({ y }) => y)];
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    width: Math.max(...xs) - minX + 1,
    height: Math.max(...ys) - minY + 1,
    parents: offsets.map(({ x, y }) => ({ x: x - minX, y: y - minY })),
    birth: { x: -minX, y: -minY },
  };
}
