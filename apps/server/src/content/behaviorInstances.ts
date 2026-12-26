import type { BehaviorInstance, CellBehaviorDefinition } from "./behaviors";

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

/** `[identifiant, budget d'héritage]`, plus le curseur d'une suite. */
type EncodedInstance = [string, number] | [string, number, number];

/**
 * Les comportements d'une cellule en une seule chaîne : ce que le Schema
 * transporte. Un tableau de Schemas par cellule coûterait le double à
 * encoder (mesure du lot 0).
 */
export function encodeBehaviorInstances(
  instances: ReadonlyArray<Readonly<BehaviorInstance>>,
): string {
  if (instances.length === 0) return "";
  return JSON.stringify(
    instances.map(
      ({ behaviorId, inheritanceRemaining, state }): EncodedInstance =>
        state
          ? [behaviorId, inheritanceRemaining, state.cursor]
          : [behaviorId, inheritanceRemaining],
    ),
  );
}

/** L'inverse de `encodeBehaviorInstances`. */
export function decodeBehaviorInstances(
  encoded: string,
): Array<Readonly<BehaviorInstance>> {
  if (encoded === "") return [];
  return (JSON.parse(encoded) as EncodedInstance[]).map(
    ([behaviorId, inheritanceRemaining, cursor]) =>
      cursor === undefined
        ? { behaviorId, inheritanceRemaining }
        : {
            behaviorId,
            inheritanceRemaining,
            state: { kind: "sequence-cursor" as const, cursor },
          },
  );
}
