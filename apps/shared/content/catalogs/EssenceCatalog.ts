import {
  validateEssenceDefinition,
  type EssenceDefinition,
} from "../essenceDefinitions";
import type { EssenceId } from "../essences";
import { createBehaviorCatalog, type BehaviorCatalog } from "./BehaviorCatalog";
import { BUILTIN_ESSENCE_DEFINITIONS } from "./builtinEssences";

/** Essences de la partie, validées contre le catalogue de comportements. */
export class EssenceCatalog {
  private readonly definitions: ReadonlyMap<
    EssenceId,
    Readonly<EssenceDefinition>
  >;

  constructor(
    definitions: ReadonlyArray<Readonly<EssenceDefinition>>,
    behaviors?: BehaviorCatalog,
  ) {
    const entries = new Map<EssenceId, Readonly<EssenceDefinition>>();
    for (const definition of definitions) {
      validateEssenceDefinition(definition);
      if (entries.has(definition.id)) {
        throw new RangeError(`Duplicate essence definition: ${definition.id}`);
      }
      for (const behaviorId of [
        ...definition.evolutionBehaviorIds,
        ...definition.weatherBehaviorIds,
        ...definition.lifecycleBehaviorIds,
        ...definition.modifierBehaviorIds,
      ]) {
        if (behaviors && !behaviors.has(behaviorId)) {
          throw new RangeError(
            `Essence ${definition.id} references unknown behavior ${behaviorId}`,
          );
        }
      }
      for (const behaviorId of definition.modifierBehaviorIds) {
        if (behaviors && behaviors.get(behaviorId).kind !== "cell.modifiers") {
          throw new RangeError(
            `Essence ${definition.id} lists ${behaviorId} as a modifier, but it declares none`,
          );
        }
      }
      entries.set(definition.id, definition);
    }
    this.definitions = entries;
    Object.freeze(this);
  }

  get(id: EssenceId): Readonly<EssenceDefinition> {
    const definition = this.definitions.get(id);
    if (!definition) throw new Error(`Unknown essence: ${id}`);
    return definition;
  }

  has(id: EssenceId): boolean {
    return this.definitions.has(id);
  }

  values(): ReadonlyArray<Readonly<EssenceDefinition>> {
    return Object.freeze([...this.definitions.values()]);
  }
}

/** Essences intégrées, validées contre ce catalogue de comportements. */
export function createEssenceCatalog(
  behaviors: BehaviorCatalog = createBehaviorCatalog(),
): EssenceCatalog {
  return new EssenceCatalog(BUILTIN_ESSENCE_DEFINITIONS, behaviors);
}
