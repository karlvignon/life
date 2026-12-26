import {
  isCellBehaviorDefinition,
  validateBehaviorDefinition,
  type BehaviorDefinition,
  type CellBehaviorDefinition,
} from "../behaviors";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "./builtinBehaviors";

/**
 * Définitions de comportements de la partie, validées et figées à la
 * construction : les intégrées et celles que déclare le contenu.
 */
export class BehaviorCatalog {
  private readonly definitions: ReadonlyMap<
    string,
    Readonly<BehaviorDefinition>
  >;

  constructor(definitions: ReadonlyArray<BehaviorDefinition>) {
    const entries = new Map<string, Readonly<BehaviorDefinition>>();
    for (const definition of definitions) {
      if (entries.has(definition.id)) {
        throw new RangeError(`Duplicate behavior definition: ${definition.id}`);
      }
      validateBehaviorDefinition(definition);
      entries.set(definition.id, deepFreeze(structuredClone(definition)));
    }
    // Ce qu'une capture active doit pouvoir être porté par la cellule.
    for (const definition of entries.values()) {
      if (definition.kind !== "cell.capturable") continue;
      for (const granted of definition.grants) {
        const target = entries.get(granted);
        if (!target || !isCellBehaviorDefinition(target)) {
          throw new RangeError(
            `Behavior ${definition.id} grants ${granted}, which no cell can carry`,
          );
        }
      }
    }
    this.definitions = entries;
    Object.freeze(this);
  }

  get(id: string): Readonly<BehaviorDefinition> {
    const definition = this.definitions.get(id);
    if (!definition) throw new Error(`Unknown behavior: ${id}`);
    return definition;
  }

  /** Définition de cet identifiant, ou undefined s'il est inconnu. */
  find(id: string): Readonly<BehaviorDefinition> | undefined {
    return this.definitions.get(id);
  }

  has(id: string): boolean {
    return this.definitions.has(id);
  }

  values(): ReadonlyArray<Readonly<BehaviorDefinition>> {
    return Object.freeze([...this.definitions.values()]);
  }
}

/**
 * Catalogue d'une partie : les comportements intégrés, puis ceux du contenu.
 * Un comportement du contenu remplace l'intégré de même identifiant.
 */
export function createBehaviorCatalog(
  contentBehaviors: ReadonlyArray<Readonly<CellBehaviorDefinition>> = [],
): BehaviorCatalog {
  const definitions = new Map<string, BehaviorDefinition>(
    BUILTIN_BEHAVIOR_DEFINITIONS.map((definition) => [
      definition.id,
      definition,
    ]),
  );
  for (const definition of contentBehaviors) {
    definitions.set(definition.id, definition);
  }
  return new BehaviorCatalog([...definitions.values()]);
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const nested of Object.values(value)) deepFreeze(nested);
  }
  return value;
}
