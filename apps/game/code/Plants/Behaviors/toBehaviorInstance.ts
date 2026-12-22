import type {
  BehaviorInstance,
  CellBehaviorDefinition,
} from "@/shared/contracts/Behavior";

/**
 * Instance portée par une cellule posée depuis une carte : identifiant du
 * comportement, budget d'héritage et progression de départ. La configuration
 * reste dans la définition, que le catalogue retrouve par l'identifiant.
 */
export function toBehaviorInstance(
  definition: Readonly<CellBehaviorDefinition>,
): Readonly<BehaviorInstance> {
  const instance = {
    behaviorId: definition.id,
    inheritanceRemaining: definition.inheritableScore,
  };
  return Object.freeze(
    definition.kind === "cell.relative-sequence"
      ? {
          ...instance,
          state: Object.freeze({ kind: "sequence-cursor" as const, cursor: 0 }),
        }
      : instance,
  );
}
