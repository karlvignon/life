import type { WeatherValues } from "./weather";

/** Ce qui porte l'attribut : une cellule vivante ou une case de la grille. */
export type AttributeScope = "cell" | "tile";

export interface AttributeDefinition {
  readonly scope: AttributeScope;
  /**
   * Ressource : consommée et rendue par des effets instantanés. Aucun
   * modificateur ne s'y applique, sa valeur courante est toujours sa base.
   */
  readonly resource?: true;
  /**
   * Bornes de l'attribut : celles de sa valeur courante, modificateurs
   * appliqués, et celles de sa base quand elle est stockée.
   */
  readonly minimum?: number;
  readonly maximum?: number;
}

/**
 * Table unique des attributs du jeu. Une stat modifiable s'ajoute ici, et
 * nulle part ailleurs : effets et modificateurs la désignent par sa clé.
 *
 * - `life` ne dépasse jamais `maximumLife` courant : l'écrivain d'attributs
 *   tient cet invariant, la table ne porte que les bornes fixes.
 * - `damageResistance` est la part d'un coup qui n'atteint pas la cellule :
 *   0 sans modificateur, 1 l'annule, une valeur négative l'amplifie. Le
 *   calcul des dégâts (`resolveDamage`) est le seul à la lire.
 * - `seedRange` est le rayon dans lequel la cellule sème : 0 sans
 *   modificateur, et une cellule de portée nulle ne sème pas.
 * - `guard` est la part d'un coup détournée de la cellule qui occupe la case
 *   vers celles qui la gardent : 0 sans modificateur. Son maximum laisse
 *   toujours une part du coup à la cible. Le partage d'un coup
 *   (`splitDamage`) est le seul à la lire.
 * - `silence` réduit au silence la cellule qui occupe la case : 0 sans
 *   modificateur, et une cellule dont la case a un `silence` positif n'a
 *   plus de pouvoir. La règle du silence (`isSilenced`) est la seule à le
 *   lire.
 *
 * `damageResistance`, `seedRange`, `guard` et `silence` n'ont pas de base
 * stockée : elle vaut 0. La base de `degrees` et de `windStrength` est la
 * météo (`tileAttributeBase`).
 */
export const ATTRIBUTES = Object.freeze({
  life: { scope: "cell", resource: true, minimum: 0 },
  maximumLife: { scope: "cell", minimum: 0 },
  reproductionPoints: { scope: "cell", resource: true, minimum: 0 },
  damageResistance: { scope: "cell", maximum: 1 },
  seedRange: { scope: "cell", minimum: 0 },
  degrees: { scope: "tile" },
  windStrength: { scope: "tile" },
  guard: { scope: "tile", minimum: 0, maximum: 0.8 },
  silence: { scope: "tile", minimum: 0 },
} as const satisfies Record<string, AttributeDefinition>);

export type AttributeId = keyof typeof ATTRIBUTES;

type AttributeIdOfScope<TScope extends AttributeScope> = {
  [TId in AttributeId]: (typeof ATTRIBUTES)[TId]["scope"] extends TScope
    ? TId
    : never;
}[AttributeId];

export type CellAttributeId = AttributeIdOfScope<"cell">;
export type TileAttributeId = AttributeIdOfScope<"tile">;

/** Tout attribut sauf les ressources : ceux qu'un modificateur peut viser. */
export type ModifiableAttributeId = {
  [TId in AttributeId]: (typeof ATTRIBUTES)[TId] extends { resource: true }
    ? never
    : TId;
}[AttributeId];

/** Attributs de cellule dont la base est stockée, donc modifiable par effet. */
export const STORED_CELL_ATTRIBUTE_IDS = Object.freeze([
  "life",
  "maximumLife",
  "reproductionPoints",
] as const satisfies ReadonlyArray<CellAttributeId>);

export type StoredCellAttributeId = (typeof STORED_CELL_ATTRIBUTE_IDS)[number];

export const ATTRIBUTE_IDS = Object.freeze(
  Object.keys(ATTRIBUTES) as AttributeId[],
);

export function isAttributeId(value: unknown): value is AttributeId {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(ATTRIBUTES, value)
  );
}

export function attributeDefinition(id: AttributeId): AttributeDefinition {
  return ATTRIBUTES[id];
}

/** Ramène une valeur dans les bornes de l'attribut. */
export function clampAttribute(id: AttributeId, value: number): number {
  const { minimum, maximum } = attributeDefinition(id);
  let clamped = value;
  if (minimum !== undefined) clamped = Math.max(minimum, clamped);
  if (maximum !== undefined) clamped = Math.min(maximum, clamped);
  return clamped;
}

export function isCellAttributeId(id: AttributeId): id is CellAttributeId {
  return attributeDefinition(id).scope === "cell";
}

export function isTileAttributeId(id: AttributeId): id is TileAttributeId {
  return attributeDefinition(id).scope === "tile";
}

/**
 * Base d'un attribut de case, avant ses modificateurs : la météo en vigueur
 * pour ceux qu'elle porte, 0 pour les autres. Une case n'a pas d'autre base.
 */
export function tileAttributeBase(
  attribute: TileAttributeId,
  weather: Readonly<WeatherValues>,
): number {
  switch (attribute) {
    case "degrees":
    case "windStrength":
      return weather[attribute];
    case "guard":
    case "silence":
      return 0;
  }
}

/** Faux pour une ressource : elle ne reçoit aucun modificateur. */
export function isModifiableAttributeId(
  id: AttributeId,
): id is ModifiableAttributeId {
  return attributeDefinition(id).resource !== true;
}

export function isStoredCellAttributeId(
  id: AttributeId,
): id is StoredCellAttributeId {
  return (STORED_CELL_ATTRIBUTE_IDS as ReadonlyArray<AttributeId>).includes(id);
}
