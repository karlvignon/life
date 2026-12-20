import { WeatherSnapshotResource } from "../../Core/Contracts/Cell.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import {
  FrameStatsResource,
  SimulationSpeedResource,
} from "../../Core/Runtime/RuntimeResources";
import { DevUIStateResource } from "../Resources/DevUIState.resource";
import { DevUIViewResource } from "../Resources/DevUIView.resource";

/** Rafraîchit le panneau de debug avec les mesures de la frame. */
export class DevUIRenderSystem implements System {
  readonly name = "dev-tools.ui-render";
  readonly phase = SystemPhase.Render;
  /** Dernier rendu de feature, juste avant la clôture de frame. */
  readonly priority = 900;
  readonly reads = [
    FrameStatsResource,
    SimulationSpeedResource,
    WeatherSnapshotResource,
  ] as const;
  readonly writes = [DevUIStateResource, DevUIViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const state = world.resources.get(DevUIStateResource);
    const stats = world.resources.get(FrameStatsResource);
    const speed = world.resources.get(SimulationSpeedResource);

    state.setFps(stats.fps);
    state.addRenderTime(stats.lastRenderDurationMs);
    state.syncSpeed({
      speed: speed.stepsPerSecond,
      minSpeed: speed.minimum,
      maxSpeed: speed.maximum,
    });
    state.syncWeather(world.resources.get(WeatherSnapshotResource));
    world.resources.get(DevUIViewResource).panel.syncFromModel(state);
  }
}
