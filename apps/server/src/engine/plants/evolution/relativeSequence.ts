import type {
  BehaviorDefinition,
  BehaviorState,
} from "@/shared/content/behaviors";
import type { CellOffset } from "@/shared/content/map/grid";
import type { BehaviorInstance } from "@/shared/content/behaviors";
import type { BehaviorCatalog } from "@/shared/content/catalogs/BehaviorCatalog";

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
    if (instance.state?.kind !== "sequence-cursor") continue;
    const { cursor } = instance.state;
    if (!Number.isSafeInteger(cursor) || cursor < 0) continue;
    const definition = catalog.find(instance.behaviorId);
    if (definition?.kind !== "cell.relative-sequence") continue;
    return definition.offsets[cursor % definition.offsets.length];
  }
  return undefined;
}

/**
 * État transmis au nouveau-né, ou rien s'il ne se transmet pas : la suite
 * avance d'un pas et reboucle.
 */
export function inheritBehaviorState(
  state: Readonly<BehaviorState>,
  definition: Readonly<BehaviorDefinition> | undefined,
): Readonly<BehaviorState> | undefined {
  switch (state.kind) {
    case "sequence-cursor":
      return definition?.kind === "cell.relative-sequence"
        ? Object.freeze({
            kind: state.kind,
            cursor: (state.cursor + 1) % definition.offsets.length,
          })
        : state;
    case "capture-progress":
      // Une capture en cours est celle de la cellule, pas de sa descendance.
      return state;
    case "runner":
      // Une course n'a qu'une tête : seule la règle de course la désigne
      // (`EvolutionBirth.behaviorState`). Née autrement, la cellule est une
      // traînée.
      return undefined;
  }
}
