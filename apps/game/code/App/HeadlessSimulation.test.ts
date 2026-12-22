import { expect, it, vi } from "vitest";
import { FakePlatform } from "../Core/Runtime/FakePlatform";
import { GameRuntime } from "../Core/Runtime/GameRuntime";
import { SimulationStepResource } from "../Core/Contracts/Simulation.contract";
import { registerGameSimulation } from "./registerGameSimulation";

// Charger PixiJS depuis la simulation, même par un import indirect, échoue :
// c'est la garantie qu'un serveur peut faire tourner les mêmes règles.
vi.mock("pixi.js", () => {
  throw new Error("the simulation must not load pixi.js");
});

it("runs the whole simulation without loading pixi.js", () => {
  const runtime = new GameRuntime();
  registerGameSimulation(runtime, new FakePlatform(320, 240));

  for (let frame = 0; frame < 8; frame += 1) runtime.tick(500);

  expect(
    runtime.world.resources.get(SimulationStepResource).cycle,
  ).toBeGreaterThan(0);
});
