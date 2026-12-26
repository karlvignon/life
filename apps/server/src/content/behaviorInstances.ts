import type {
  BehaviorInstance,
  BehaviorState,
  CellBehaviorDefinition,
} from "./behaviors";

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

/**
 * Progression d'un comportement, sous sa forme transportée : un nombre pour
 * le curseur d'une suite, `[joueur, cycles]` pour une capture en cours.
 */
type EncodedState = number | [playerId: string, cycles: number];

/** `[identifiant, budget d'héritage]`, plus sa progression s'il en a une. */
type EncodedInstance = [string, number] | [string, number, EncodedState];

function encodeState(state: Readonly<BehaviorState>): EncodedState {
  switch (state.kind) {
    case "sequence-cursor":
      return state.cursor;
    case "capture-progress":
      return [state.playerId, state.cycles];
  }
}

function decodeState(encoded: EncodedState): BehaviorState {
  return typeof encoded === "number"
    ? { kind: "sequence-cursor", cursor: encoded }
    : { kind: "capture-progress", playerId: encoded[0], cycles: encoded[1] };
}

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
          ? [behaviorId, inheritanceRemaining, encodeState(state)]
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
    ([behaviorId, inheritanceRemaining, state]) =>
      state === undefined
        ? { behaviorId, inheritanceRemaining }
        : { behaviorId, inheritanceRemaining, state: decodeState(state) },
  );
}
