import type { CellRecord } from "../../Core/Contracts/Cell.contract";
import {
  componentEntry,
  type ComponentEntry,
} from "../../Core/ECS/ComponentType";
import {
  BehaviorSetComponentType,
  createBehaviorSet,
} from "../Components/BehaviorSet.component";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import { LifecycleStateComponentType } from "../Components/LifecycleState.component";

/**
 * Ce que Plants apporte à une cellule reçue du serveur : son essence, ses
 * comportements, son cycle de naissance. Map crée l'entité et pose ces
 * composants sans les connaître.
 */
export function plantCellReplicaComponents(
  record: CellRecord,
): ReadonlyArray<ComponentEntry> {
  return [
    componentEntry(
      EssenceRefComponentType,
      Object.freeze({ essenceId: record.essenceId }),
    ),
    plantCellBehaviors(record),
    componentEntry(
      LifecycleStateComponentType,
      Object.freeze({ bornAtCycle: record.bornAtCycle }),
    ),
  ] as ReadonlyArray<ComponentEntry>;
}

/**
 * Comportements décrits par l'état d'une cellule. Sert aussi quand une pose
 * recouvre une cellule déjà vivante : elle garde son essence et son âge, et
 * reçoit les comportements du motif. Refuse des comportements invalides.
 */
export function plantCellBehaviors(
  record: Pick<CellRecord, "behaviors">,
): ComponentEntry {
  return componentEntry(
    BehaviorSetComponentType,
    createBehaviorSet(record.behaviors),
  ) as ComponentEntry;
}
