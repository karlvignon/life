import type { CellOffset } from "./grid";

export interface BirthShapeDefinition {
  /** Nom court affiché dans le sélecteur de forme. */
  readonly label: string;
  /** Décrit la pose des parents dans le texte de règle des cartes. */
  readonly parentsText: string;
  /** Positions des parents, relatives à la case à naître. */
  readonly offsets: ReadonlyArray<Readonly<CellOffset>>;
}

/** Formes de naissance disponibles. En ajouter une ici suffit à la proposer. */
export const BIRTH_SHAPES = {
  cross: {
    label: "Cross",
    parentsText: "les 4 parents en croix",
    offsets: [
      { x: 0, y: -1 },
      { x: -1, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ],
  },
  ring: {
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
  diagonal: {
    label: "Diagonal",
    parentsText: "les 4 parents en diagonale",
    offsets: [
      { x: -1, y: -1 },
      { x: 1, y: -1 },
      { x: -1, y: 1 },
      { x: 1, y: 1 },
    ],
  },
} as const satisfies Record<string, BirthShapeDefinition>;

export type BirthShapeId = keyof typeof BIRTH_SHAPES;

/**
 * Forme de naissance de chaque famille au lancement d'une partie. La partie
 * en cours garde la sienne dans `GameBalance`, où elle peut changer.
 */
export const DEFAULT_FAMILY_BIRTH_SHAPE = {
  mushroom: "cross",
  flora: "ring",
  tree: "diagonal",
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

/**
 * Forme ramenée dans le repère des motifs de carte : origine au coin
 * haut-gauche du cadre qui contient les parents et la case à naître.
 */
export function layoutBirthShape(shapeId: BirthShapeId): BirthShapeLayout {
  const offsets: ReadonlyArray<Readonly<CellOffset>> =
    BIRTH_SHAPES[shapeId].offsets;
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
