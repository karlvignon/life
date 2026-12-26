import { defineResource } from "../ECS/ComponentType";

export interface DeltaTimeResourceValue {
  milliseconds: number;
}

export interface SimulationSpeedResourceValue {
  stepsPerSecond: number;
  readonly minimum: number;
  readonly maximum: number;
}

export const DeltaTimeResource =
  defineResource<DeltaTimeResourceValue>("runtime.delta-time");
export const SimulationSpeedResource =
  defineResource<SimulationSpeedResourceValue>("game.simulation-speed");
