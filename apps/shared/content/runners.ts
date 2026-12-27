import type {
  BehaviorDefinition,
  BehaviorInstance,
  RunnerCourse,
  WaypointRunnerDefinition,
} from "./behaviors";

/**
 * Lecture d'une course vers un waypoint (`cell.waypoint-runner`) dans les
 * comportements d'une cellule. La règle elle-même est celle du moteur
 * (`engine/plants/evolution/waypointRun.ts`) ; ce qui est ici se lit de la
 * même façon chez lui et chez un client, qui montre où en est une tête.
 */

/** La course dont une cellule est la tête. */
export interface Runner {
  readonly instance: Readonly<BehaviorInstance>;
  readonly definition: Readonly<WaypointRunnerDefinition>;
  /** Son cap ; absent tant qu'elle n'en a pris aucun. */
  readonly course: Readonly<RunnerCourse> | undefined;
}

/**
 * La course dont la cellule est la tête, s'il y en a une : elle en porte
 * l'état. Une cellule qui a déjà fait naître ne le porte plus.
 */
export function runnerOf(
  instances: ReadonlyArray<Readonly<BehaviorInstance>>,
  definitionOf: (id: string) => Readonly<BehaviorDefinition> | undefined,
): Runner | undefined {
  for (const instance of instances) {
    if (instance.state?.kind !== "runner") continue;
    const definition = definitionOf(instance.behaviorId);
    if (definition?.kind !== "cell.waypoint-runner") continue;
    return { instance, definition, course: instance.state.course };
  }
  return undefined;
}

/** Où en est l'attente d'une tête avant de pouvoir faire naître. */
export interface RunnerBuffer {
  /** Cycles déjà attendus depuis sa naissance, plafonnés à `required`. */
  readonly waited: number;
  /** Cycles qu'il faut avoir attendus. */
  readonly required: number;
}

/**
 * L'attente d'une tête : une tête ne fait naître qu'une fois, puis passe la
 * main, si bien que son âge est tout ce qu'il y a à compter. `null` pour une
 * cellule qui n'est la tête d'aucune course.
 */
export function runnerBuffer(
  instances: ReadonlyArray<Readonly<BehaviorInstance>>,
  definitionOf: (id: string) => Readonly<BehaviorDefinition> | undefined,
  bornAtCycle: number,
  cycle: number,
): RunnerBuffer | null {
  const runner = runnerOf(instances, definitionOf);
  if (!runner) return null;
  const required = runner.definition.bufferCycles;
  return {
    waited: Math.min(required, Math.max(0, cycle - bornAtCycle)),
    required,
  };
}

/** Vrai quand la tête a attendu son compte : elle peut faire naître. */
export function isRunnerReady(buffer: Readonly<RunnerBuffer>): boolean {
  return buffer.waited >= buffer.required;
}
