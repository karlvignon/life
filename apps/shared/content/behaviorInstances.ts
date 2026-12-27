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
  switch (definition.kind) {
    case "cell.relative-sequence":
      return Object.freeze({
        ...instance,
        state: Object.freeze({ kind: "sequence-cursor" as const, cursor: 0 }),
      });
    case "cell.waypoint-runner":
      // Posée par une carte, la cellule est la tête de sa propre course.
      return Object.freeze({
        ...instance,
        state: Object.freeze({ kind: "runner" as const }),
      });
    default:
      return Object.freeze(instance);
  }
}

/**
 * Progression d'un comportement, sous sa forme transportée : un nombre pour
 * le curseur d'une suite, `[joueur, cycles]` pour une capture en cours, et
 * pour une tête de course son cap (`[origine, x, y, rang, numéro de pose]`),
 * ou `[]` tant qu'elle n'en a pas pris.
 */
type EncodedCourse =
  [] | [origin: number, x: number, y: number, step: number, revision: number];
type EncodedState = number | [playerId: string, cycles: number] | EncodedCourse;

/** `[identifiant, budget d'héritage]`, plus sa progression s'il en a une. */
type EncodedInstance = [string, number] | [string, number, EncodedState];

function encodeState(state: Readonly<BehaviorState>): EncodedState {
  switch (state.kind) {
    case "sequence-cursor":
      return state.cursor;
    case "capture-progress":
      return [state.playerId, state.cycles];
    case "runner": {
      const { course } = state;
      return course
        ? [
            course.origin,
            course.heading.x,
            course.heading.y,
            course.step,
            course.revision,
          ]
        : [];
    }
  }
}

function decodeState(encoded: EncodedState): BehaviorState {
  if (typeof encoded === "number") {
    return { kind: "sequence-cursor", cursor: encoded };
  }
  // Seule une capture commence par un joueur.
  if (typeof encoded[0] === "string") {
    const [playerId, cycles] = encoded as [string, number];
    return { kind: "capture-progress", playerId, cycles };
  }
  if (encoded.length === 0) return { kind: "runner" };
  const [origin, x, y, step, revision] = encoded as Exclude<EncodedCourse, []>;
  return {
    kind: "runner",
    course: { origin, heading: { x, y }, step, revision },
  };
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
