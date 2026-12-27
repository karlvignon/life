import {
  DEFAULT_MAX_SPEED,
  DEFAULT_MIN_SPEED,
  DEFAULT_SPEED,
  SIMULATION_TICK_RATE,
  type SimulationSpeedConfig,
} from "@/shared/content/simulationSpeed";

/** Horloge de la partie : le cycle courant et la vitesse en vigueur. */
export interface ClockState {
  /** Dernier cycle produit ; 0 avant le premier. */
  cycle: number;
  /** Vrai pendant le seul pas qui exécute la simulation de ce cycle. */
  cycleOpened: boolean;
  /** Cycles par seconde. */
  stepsPerSecond: number;
  /** Temps écoulé qui n'a pas encore produit de cycle. */
  accumulatorMs: number;
}

/** Bornes de vitesse de la partie, fixées au lancement. */
export interface SpeedBounds {
  readonly minimum: number;
  readonly maximum: number;
  readonly initial: number;
}

/**
 * Un pas produit au plus un cycle : la vitesse ne dépasse jamais la fréquence
 * des pas.
 */
export function resolveSpeedBounds(
  config: SimulationSpeedConfig = {},
): SpeedBounds {
  const minimum = config.minSpeed ?? DEFAULT_MIN_SPEED;
  const maximum = Math.max(
    minimum,
    Math.min(config.maxSpeed ?? DEFAULT_MAX_SPEED, SIMULATION_TICK_RATE),
  );
  const initial = Math.min(
    maximum,
    Math.max(minimum, config.initialSpeed ?? DEFAULT_SPEED),
  );
  return { minimum, maximum, initial };
}

export function createClock(bounds: SpeedBounds): ClockState {
  return {
    cycle: 0,
    cycleOpened: false,
    stepsPerSecond: bounds.initial,
    accumulatorMs: 0,
  };
}

/** Vitesse demandée, ramenée dans les bornes de la partie. */
export function clampSpeed(
  bounds: SpeedBounds,
  stepsPerSecond: number,
): number {
  return Math.min(bounds.maximum, Math.max(bounds.minimum, stepsPerSecond));
}

/**
 * Cycles dus pour ce temps écoulé, au plus `maxSteps`. Le retard au-delà est
 * abandonné : la simulation ralentit au lieu de rattraper sans fin.
 */
export function consumeDueSteps(
  clock: ClockState,
  dtMs: number,
  maxSteps = 1,
): number {
  if (!Number.isFinite(dtMs) || dtMs < 0) {
    throw new RangeError("dtMs must be a non-negative finite number");
  }
  if (!Number.isSafeInteger(maxSteps) || maxSteps <= 0) {
    throw new RangeError("maxSteps must be a positive safe integer");
  }
  if (!Number.isFinite(clock.stepsPerSecond) || clock.stepsPerSecond < 0) {
    throw new RangeError("stepsPerSecond must be a non-negative finite number");
  }
  if (clock.stepsPerSecond === 0) return 0;

  const stepIntervalMs = 1000 / clock.stepsPerSecond;
  clock.accumulatorMs += dtMs;
  let steps = 0;
  while (clock.accumulatorMs >= stepIntervalMs && steps < maxSteps) {
    steps += 1;
    clock.accumulatorMs -= stepIntervalMs;
  }
  if (clock.accumulatorMs >= stepIntervalMs) {
    clock.accumulatorMs = stepIntervalMs;
  }
  return steps;
}
