import type {
  InnateModifierReader,
  InnateModifierSource,
} from "../../../Attributes/main";
import type { World } from "../../../Core/ECS/World";
import { BehaviorSetComponentType } from "../../Components/BehaviorSet.component";
import { EssenceRefComponentType } from "../../Components/EssenceRef.component";
import { innateModifiers } from "@/server/src/content/behaviors";
import { BehaviorCatalogResource } from "../../Resources/BehaviorCatalog.resource";
import { EssenceCatalogResource } from "../../Resources/EssenceCatalog.resource";
import {
  behaviorsActive,
  createCellGrowthReader,
} from "../../Utilities/CellGrowth";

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

export { innateModifiers };

/** Ce que Plants fournit au moteur d'attributs. */
export const PLANTS_INNATE_MODIFIER_SOURCE: InnateModifierSource =
  Object.freeze({ createReader: createInnateModifierReader });
