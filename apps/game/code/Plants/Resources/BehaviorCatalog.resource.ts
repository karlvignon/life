import { defineResource } from "../../Core/ECS/ComponentType";
import {
  validateBehaviorDefinition,
  type BehaviorDefinition,
} from "@/shared/contracts/Behavior";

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

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const nested of Object.values(value)) deepFreeze(nested);
  }
  return value;
}

export const BehaviorCatalogResource = defineResource<BehaviorCatalog>(
  "plants.behavior-catalog",
);
