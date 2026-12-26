import {
  clampAttribute,
  isAttributeId,
  isModifiableAttributeId,
  type AttributeId,
  type ModifiableAttributeId,
} from "./attributes";

/**
 * - `add` s'ajoute à la base ;
 * - `percent` s'ajoute au multiplicateur : 0.5 vaut +50 %, -1 annule.
 */
export type ModifierOperation = "add" | "percent";

export const MODIFIER_OPERATIONS: ReadonlyArray<ModifierOperation> =
  Object.freeze(["add", "percent"]);

/** Opération sur un attribut : la seule forme de modificateur du jeu. */
export interface ModifierDefinition {
  readonly attribute: ModifiableAttributeId;
  readonly operation: ModifierOperation;
  readonly value: number;
}

/** Durée de vie d'un modificateur posé par un effet, en cycles de simulation. */
export type ModifierLifetime =
  | { readonly type: "while-source-alive" }
  | { readonly type: "cycles"; readonly duration: number }
  | { readonly type: "permanent" };

/**
 * Fonction pure : valeur courante d'un attribut.
 *
 * `(base + Σ add) × (1 + Σ percent)`, bornée par la définition de l'attribut.
 * Le résultat ne dépend pas de l'ordre des modificateurs ; ceux qui visent un
 * autre attribut sont ignorés.
 */
export function aggregateAttribute(
  attribute: AttributeId,
  base: number,
  modifiers: Iterable<Readonly<ModifierDefinition>>,
): number {
  let added = 0;
  let percent = 0;
  for (const modifier of modifiers) {
    if (modifier.attribute !== attribute) continue;
    if (modifier.operation === "add") added += modifier.value;
    else percent += modifier.value;
  }
  return clampAttribute(attribute, (base + added) * (1 + percent));
}

export function validateModifierDefinition(
  modifier: Readonly<ModifierDefinition>,
): void {
  if (!isAttributeId(modifier.attribute)) {
    throw new RangeError(`unknown attribute: ${String(modifier.attribute)}`);
  }
  if (!isModifiableAttributeId(modifier.attribute)) {
    throw new RangeError(
      `${modifier.attribute} is a resource: it takes effects, not modifiers`,
    );
  }
  if (!MODIFIER_OPERATIONS.includes(modifier.operation)) {
    throw new RangeError(
      `unknown modifier operation: ${String(modifier.operation)}`,
    );
  }
  if (!Number.isFinite(modifier.value)) {
    throw new RangeError("modifier value must be finite");
  }
}

export function validateModifierLifetime(
  lifetime: Readonly<ModifierLifetime>,
): void {
  if (
    lifetime.type === "cycles" &&
    (!Number.isSafeInteger(lifetime.duration) || lifetime.duration <= 0)
  ) {
    throw new RangeError("modifier duration must be a positive safe integer");
  }
}
