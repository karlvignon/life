import { describe, expect, it } from "vitest";
import { SIMULATION_TICK_MS } from "@/shared/content/simulationSpeed";
import { FixedTimestep, MAX_CATCH_UP_TICKS } from "./FixedTimestep";

describe("FixedTimestep", () => {
  it("steps at the rate of the simulation by default", () => {
    expect(new FixedTimestep().tickMs).toBe(SIMULATION_TICK_MS);
  });

  it("owes one step per elapsed tick, and keeps the remainder", () => {
    const timestep = new FixedTimestep(10);

    expect(timestep.advance(9)).toBe(0);
    expect(timestep.advance(1)).toBe(1);
    expect(timestep.advance(25)).toBe(2);
    expect(timestep.advance(5)).toBe(1);
  });

  it("catches up a bounded number of steps, then starts over", () => {
    const timestep = new FixedTimestep(10);

    expect(timestep.advance(10 * (MAX_CATCH_UP_TICKS + 3))).toBe(
      MAX_CATCH_UP_TICKS,
    );
    // Le retard abandonné ne revient pas au pas suivant.
    expect(timestep.advance(9)).toBe(0);
    expect(timestep.advance(1)).toBe(1);
  });

  it.each([Number.NaN, -1, Number.POSITIVE_INFINITY])(
    "refuses an elapsed time of %s",
    (elapsed) => {
      expect(() => new FixedTimestep(10).advance(elapsed)).toThrow(RangeError);
    },
  );

  it.each([
    [0, 5],
    [-1, 5],
    [Number.NaN, 5],
    [10, 0],
    [10, 1.5],
  ])("refuses a tick of %s ms caught up %s times", (tickMs, catchUp) => {
    expect(() => new FixedTimestep(tickMs, catchUp)).toThrow(RangeError);
  });
});
