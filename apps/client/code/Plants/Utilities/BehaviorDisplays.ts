import type { BehaviorDisplay } from "@/shared/content/behaviorDisplay";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import {
  BehaviorSetComponentType,
  type BehaviorSetComponent,
} from "../Components/BehaviorSet.component";
import { BehaviorCatalogResource } from "../Resources/BehaviorCatalog.resource";

/** Ce que montre une cellule dont aucun comportement ne se montre. */
export const NO_BEHAVIOR_DISPLAYS: ReadonlyArray<BehaviorDisplay> =
  Object.freeze([]);

/**
 * Lit ce que les comportements portés par une cellule montrent au joueur,
 * dans l'ordre où elle les porte. Ceux de son essence n'y sont pas : ils sont
 * les mêmes pour toute la famille. Une cellule qui pousse les montre déjà.
 */
export function createBehaviorDisplayReader(
  world: World,
): (entity: EntityId) => ReadonlyArray<BehaviorDisplay> {
  const catalog = world.resources.get(BehaviorCatalogResource);
  const displaysOf = ({ behaviors }: BehaviorSetComponent) => {
    const displays = behaviors.flatMap(({ behaviorId }) => {
      const display = catalog.has(behaviorId)
        ? catalog.get(behaviorId).display
        : undefined;
      return display ? [display] : [];
    });
    return displays.length > 0 ? displays : NO_BEHAVIOR_DISPLAYS;
  };
  return (entity) => {
    const behaviorSet = world.getComponent(entity, BehaviorSetComponentType);
    return behaviorSet ? displaysOf(behaviorSet) : NO_BEHAVIOR_DISPLAYS;
  };
}
