import { describe, expect, it } from "vitest";
import { SimulationSpeedComponent } from "./SimulationSpeed.component";

describe("SimulationSpeedComponent", () => {
  it("clamps the configured speed", () => {
    const model = new SimulationSpeedComponent(0, 8, 12);

    expect(model.getSpeed()).toBe(8);
  });
});
