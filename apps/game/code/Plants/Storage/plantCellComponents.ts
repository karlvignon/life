import type { LivingCellData } from "../../Core/Contracts/Cell.contract";
import {
  componentEntry,
  type ComponentEntry,
} from "../../Core/ECS/ComponentType";
import {
  BehaviorSetComponentType,
  createBehaviorSet,
  createBehaviorSetFromIds,
} from "../Components/BehaviorSet.component";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import {
  LifecycleStateComponentType,
  NewbornTag,
} from "../Components/LifecycleState.component";

/**
 * Ce que Plants apporte à une cellule qui naît : son essence, ses
 * comportements, son âge et la marque de nouveau-né que `plants.lifecycle`
 * consommera. Map crée l'entité et pose ces composants sans les connaître.
 */
export function plantCellComponents(
  data: LivingCellData,
  cycle: number,
): ReadonlyArray<ComponentEntry> {
  return [
    componentEntry(
      EssenceRefComponentType,
      Object.freeze({ essenceId: data.essenceId }),
    ),
    plantCellBehaviors(data),
    componentEntry(
      LifecycleStateComponentType,
      Object.freeze({ bornAtCycle: cycle }),
    ),
    componentEntry(NewbornTag, true),
  ] as ReadonlyArray<ComponentEntry>;
}

/**
 * Comportements décrits par les données d'une cellule. Sert aussi quand une
 * pose recouvre une cellule déjà vivante : elle garde son essence et son âge,
 * et reçoit les comportements du motif. Refuse des comportements invalides.
 */
export function plantCellBehaviors(
  data: Pick<LivingCellData, "behaviors" | "behaviorIds">,
): ComponentEntry {
  return componentEntry(
    BehaviorSetComponentType,
    data.behaviors
      ? createBehaviorSet(data.behaviors)
      : createBehaviorSetFromIds(data.behaviorIds ?? []),
  ) as ComponentEntry;
}
