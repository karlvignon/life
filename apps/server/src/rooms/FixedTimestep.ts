import { SIMULATION_TICK_MS } from "@/shared/content/simulationSpeed";

/** Pas rattrapés au plus en un appel ; le retard au-delà est abandonné. */
export const MAX_CATCH_UP_TICKS = 5;

/**
 * Convertit le temps réel écoulé en un nombre entier de pas de durée fixe.
 * Le temps mesuré ne décide que du nombre de pas : il n'entre jamais dans un
 * calcul du moteur, qui reçoit toujours `tickMs`.
 */
export class FixedTimestep {
  private accumulatorMs = 0;

  constructor(
    readonly tickMs = SIMULATION_TICK_MS,
    private readonly maxCatchUpTicks = MAX_CATCH_UP_TICKS,
  ) {
    if (!Number.isFinite(tickMs) || tickMs <= 0) {
      throw new RangeError("tickMs must be a positive finite number");
    }
    if (!Number.isSafeInteger(maxCatchUpTicks) || maxCatchUpTicks <= 0) {
      throw new RangeError("maxCatchUpTicks must be a positive safe integer");
    }
  }

  /** Pas dus pour ce temps écoulé, au plus `maxCatchUpTicks`. */
  advance(elapsedMs: number): number {
    if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
      throw new RangeError("elapsedMs must be a non-negative finite number");
    }
    this.accumulatorMs += elapsedMs;
    let ticks = 0;
    while (this.accumulatorMs >= this.tickMs && ticks < this.maxCatchUpTicks) {
      this.accumulatorMs -= this.tickMs;
      ticks += 1;
    }
    // Après un gel du processus, on repart au lieu de rattraper.
    if (this.accumulatorMs >= this.tickMs) this.accumulatorMs = 0;
    return ticks;
  }
}
