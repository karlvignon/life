import {
  isCellBehaviorDefinition,
  validateBehaviorDefinition,
  type BehaviorDefinition,
  type CellBehaviorDefinition,
} from "../behaviors";
import type { GridKind } from "../map/grid";
import { DEFAULT_GRID_KIND, gridShapeOf } from "../map/mapGrid";
import { builtinBehaviorsOf } from "./builtinBehaviors";

/**
 * Définitions de comportements de la partie, validées et figées à la
 * construction : les intégrées et celles que déclare le contenu.
 */
export class BehaviorCatalog {
  private readonly definitions: ReadonlyMap<
    string,
    Readonly<BehaviorDefinition>
  >;

  constructor(
    definitions: ReadonlyArray<BehaviorDefinition>,
    /** Type de grille de la partie : une règle s'y valide (nombre de voisines). */
    gridKind: GridKind = DEFAULT_GRID_KIND,
  ) {
    const shape = gridShapeOf(gridKind);
    const entries = new Map<string, Readonly<BehaviorDefinition>>();
    for (const definition of definitions) {
      if (entries.has(definition.id)) {
        throw new RangeError(`Duplicate behavior definition: ${definition.id}`);
      }
      validateBehaviorDefinition(definition, shape);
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
 * Catalogue d'une partie : les comportements intégrés de son type de grille,
 * puis ceux du contenu. Un comportement du contenu remplace celui de même
 * identifiant déclaré avant lui, intégré ou non, sans changer son rang.
 */
export function createBehaviorCatalog(
  contentBehaviors: ReadonlyArray<Readonly<CellBehaviorDefinition>> = [],
  gridKind: GridKind = DEFAULT_GRID_KIND,
): BehaviorCatalog {
  const definitions = new Map<string, BehaviorDefinition>(
    builtinBehaviorsOf(gridKind).map((definition) => [
      definition.id,
      definition,
    ]),
  );
  for (const definition of contentBehaviors) {
    definitions.set(definition.id, definition);
  }
  return new BehaviorCatalog([...definitions.values()], gridKind);
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const nested of Object.values(value)) deepFreeze(nested);
  }
  return value;
}
