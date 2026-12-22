/**
 * Accumulateur de temps de simulation : dit combien de pas sont dus pour le
 * temps écoulé. Il ne compte pas les cycles : le numéro de cycle n'existe
 * qu'à un endroit, `SimulationStepResource`.
 */
export class GameClock {
  private accumulatorMs = 0;

  /**
   * Pas de simulation dus, au plus `maxSteps` par appel. Le retard au-delà
   * est abandonné : la simulation ralentit au lieu de rattraper sans fin.
   */
  consumeDueSteps(dtMs: number, stepsPerSecond: number, maxSteps = 1): number {
    if (!Number.isFinite(dtMs) || dtMs < 0) {
      throw new RangeError("dtMs must be a non-negative finite number");
    }
    if (!Number.isFinite(stepsPerSecond) || stepsPerSecond < 0) {
      throw new RangeError(
        "stepsPerSecond must be a non-negative finite number",
      );
    }
    if (!Number.isSafeInteger(maxSteps) || maxSteps <= 0) {
      throw new RangeError("maxSteps must be a positive safe integer");
    }
    if (stepsPerSecond === 0) {
      return 0;
    }

    const stepIntervalMs = 1000 / stepsPerSecond;
    this.accumulatorMs += dtMs;
    let steps = 0;

    while (this.accumulatorMs >= stepIntervalMs && steps < maxSteps) {
      steps += 1;
      this.accumulatorMs -= stepIntervalMs;
    }

    if (this.accumulatorMs >= stepIntervalMs) {
      this.accumulatorMs = stepIntervalMs;
    }

    return steps;
  }
}
