import type { Application, Container } from "pixi.js";
import { GameCycleComponent } from "../Components/GameCycle.component";
import { GameStateComponent } from "../Components/GameState.component";
import { defineResource } from "../ECS/ComponentType";
import { DomainEventQueue } from "../Events/DomainEventQueue";
import type { GameDomainEventMap } from "../Events/GameEvents";

export interface DeltaTimeResourceValue {
  milliseconds: number;
}

export interface SimulationSpeedResourceValue {
  stepsPerSecond: number;
}

export interface RenderContext {
  readonly application: Application;
  readonly stage: Container;
  readonly uiRoot?: Container;
}

export interface ScreenSize {
  width: number;
  height: number;
}

export interface PixiRoots {
  readonly stage: Container;
  readonly uiRoots: readonly Container[];
}

export const DeltaTimeResource =
  defineResource<DeltaTimeResourceValue>("runtime.delta-time");
export const SimulationSpeedResource =
  defineResource<SimulationSpeedResourceValue>("game.simulation-speed");
export const GameClockResource =
  defineResource<GameCycleComponent>("game.clock");
export const GameStateResource =
  defineResource<GameStateComponent>("game.state");
export const DomainEventsResource =
  defineResource<DomainEventQueue<GameDomainEventMap>>("game.domain-events");
export const RenderContextResource = defineResource<RenderContext>(
  "runtime.render-context",
);
export const ApplicationResource = defineResource<Application>(
  "runtime.pixi-application",
);
export const ScreenSizeResource = defineResource<ScreenSize>(
  "runtime.screen-size",
);
export const PixiRootsResource =
  defineResource<PixiRoots>("runtime.pixi-roots");
