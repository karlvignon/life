import type { ModifierDefinition } from "@/shared/contracts/Modifier";
import type {
  InnateModifierReader,
  InnateModifierSource,
} from "../../../Attributes/main";
import type { World } from "../../../Core/ECS/World";
import { BehaviorSetComponentType } from "../../Components/BehaviorSet.component";
import { EssenceRefComponentType } from "../../Components/EssenceRef.component";
import type { BehaviorDefinition } from "@/shared/contracts/Behavior";
import { BehaviorCatalogResource } from "../../Resources/BehaviorCatalog.resource";
import { EssenceCatalogResource } from "../../Resources/EssenceCatalog.resource";
import {
  behaviorsActive,
  createCellGrowthReader,
} from "../../Utilities/CellGrowth";

/**
 * Fonction pure : modificateurs innés déclarés par des comportements. Seuls
 * les comportements `cell.modifiers` en portent.
 */
export function innateModifiers(
  definitions: Iterable<Readonly<BehaviorDefinition>>,
): Array<Readonly<ModifierDefinition>> {
  const modifiers: Array<Readonly<ModifierDefinition>> = [];
  for (const definition of definitions) {
    if (definition.kind === "cell.modifiers") {
      modifiers.push(...definition.modifiers);
    }
  }
  return modifiers;
}

/**
 * Modificateurs innés d'une cellule : ceux des comportements `cell.modifiers`
 * de son essence et des siens. Aucun tant qu'elle pousse.
 */
export function createInnateModifierReader(world: World): InnateModifierReader {
  const essences = world.resources.get(EssenceCatalogResource);
  const behaviors = world.resources.get(BehaviorCatalogResource);
  const growthOf = createCellGrowthReader(world);

  return (entity) => {
    if (!behaviorsActive(growthOf(entity))) return [];
    const essenceRef = world.getComponent(entity, EssenceRefComponentType);
    const behaviorSet = world.getComponent(entity, BehaviorSetComponentType);
    return innateModifiers([
      ...(essenceRef
        ? essences
            .get(essenceRef.essenceId)
            .modifierBehaviorIds.map((id) => behaviors.get(id))
        : []),
      ...(behaviorSet?.behaviors ?? []).flatMap(({ behaviorId }) =>
        behaviors.has(behaviorId) ? [behaviors.get(behaviorId)] : [],
      ),
    ]);
  };
}

/** Ce que Plants fournit au moteur d'attributs. */
export const PLANTS_INNATE_MODIFIER_SOURCE: InnateModifierSource =
  Object.freeze({ createReader: createInnateModifierReader });
