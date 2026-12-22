import type {
  BehaviorDefinition,
  BehaviorState,
} from "@/shared/contracts/Behavior";
import type { CellOffset } from "@/shared/contracts/Grid";
import type { BehaviorInstance } from "../../Components/BehaviorSet.component";
import type { BehaviorCatalog } from "../../Resources/BehaviorCatalog.resource";

/**
 * Suite de naissances (`cell.relative-sequence`). La suite elle-même est une
 * donnée de la définition ; la cellule ne porte que sa position dedans.
 */

/** Prochaine case de la suite que porte la cellule, s'il y en a une. */
export function nextSequenceOffset(
  instances: ReadonlyArray<Readonly<BehaviorInstance>>,
  catalog: BehaviorCatalog,
): Readonly<CellOffset> | undefined {
  for (const instance of instances) {
    const cursor = instance.state?.cursor;
    if (
      instance.state?.kind !== "sequence-cursor" ||
      !Number.isSafeInteger(cursor) ||
      cursor! < 0
    ) {
      continue;
    }
    const definition = catalog.find(instance.behaviorId);
    if (definition?.kind !== "cell.relative-sequence") continue;
    return definition.offsets[cursor! % definition.offsets.length];
  }
  return undefined;
}

/** État transmis au nouveau-né : la suite avance d'un pas et reboucle. */
export function inheritBehaviorState(
  state: Readonly<BehaviorState>,
  definition: Readonly<BehaviorDefinition> | undefined,
): Readonly<BehaviorState> {
  switch (state.kind) {
    case "sequence-cursor":
      return definition?.kind === "cell.relative-sequence"
        ? Object.freeze({
            kind: state.kind,
            cursor: (state.cursor + 1) % definition.offsets.length,
          })
        : state;
  }
}
