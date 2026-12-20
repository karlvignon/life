import { defineResource } from "../../Core/ECS/ComponentType";
import {
  freezeBehaviorDefinition,
  type BehaviorDefinition,
} from "../Definitions/BehaviorDefinition";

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
      entries.set(definition.id, freezeBehaviorDefinition(definition));
    }
    this.definitions = entries;
    Object.freeze(this);
  }

  get(id: string): Readonly<BehaviorDefinition> {
    const definition = this.definitions.get(id);
    if (!definition) throw new Error(`Unknown behavior: ${id}`);
    return definition;
  }

  has(id: string): boolean {
    return this.definitions.has(id);
  }

  values(): ReadonlyArray<Readonly<BehaviorDefinition>> {
    return Object.freeze([...this.definitions.values()]);
  }
}

export const BehaviorCatalogResource = defineResource<BehaviorCatalog>(
  "plants.behavior-catalog",
);
