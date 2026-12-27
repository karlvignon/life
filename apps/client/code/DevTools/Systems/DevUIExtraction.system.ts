import {
  CardCatalogResource,
  CardRulesResource,
  presentBehaviorCards,
} from "../../Cards/main";
import { DevSettingsResource } from "../../Core/Contracts/DevSettings.contract";
import { WeatherSnapshotResource } from "../../Core/Contracts/Weather.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import type { World } from "../../Core/ECS/World";
import { FrameStatsResource } from "../../Core/Runtime/ClientResources";
import { SimulationSpeedResource } from "../../Core/Runtime/RuntimeResources";
import { WeatherOverrideResource } from "../../Weather/main";
import {
  DevUIMetricsResource,
  type DevUIMetrics,
} from "../Resources/DevUIMetrics.resource";
import { DevUIPanelStateResource } from "../Resources/DevUIPanelState.resource";
import { DevUIViewDataResource } from "../Resources/DevUIViewData.resource";
import { presentDevUI, type DevUIViewData } from "../Utilities/DevUIViewData";

/**
 * Lisse les mesures de la frame, puis dérive ce que le panneau affiche de
 * l'état des features : chaque bascule reflète son propriétaire.
 */
export class DevUIExtractionSystem implements System {
  readonly name = "dev-tools.ui-extraction";
  readonly phase = SystemPhase.RenderExtraction;
  readonly reads = [
    FrameStatsResource,
    SimulationSpeedResource,
    WeatherSnapshotResource,
    WeatherOverrideResource,
    CardRulesResource,
    CardCatalogResource,
    DevSettingsResource,
    DevUIPanelStateResource,
  ] as const;
  readonly writes = [DevUIMetricsResource, DevUIViewDataResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const metrics = world.resources.get(DevUIMetricsResource);
    const stats = world.resources.get(FrameStatsResource);
    metrics.setFps(stats.fps);
    metrics.addRenderTime(stats.lastRenderDurationMs);
    world.resources.set(DevUIViewDataResource, extractDevUI(world, metrics));
  }
}

export function extractDevUI(
  world: World,
  metrics: DevUIMetrics,
): DevUIViewData {
  return presentDevUI({
    ...world.resources.get(DevUIPanelStateResource),
    behaviors: presentBehaviorCards(
      world.resources.get(CardCatalogResource).cards,
    ),
    fps: metrics.getFps(),
    averageRenderTimeMs: metrics.getAverageRenderTimeMs(),
    speed: world.resources.get(SimulationSpeedResource),
    weather: world.resources.get(WeatherSnapshotResource),
    weatherOverride: world.resources.get(WeatherOverrideResource).value,
    cardStaminaCostsDisabled:
      world.resources.get(CardRulesResource).staminaCostsDisabled,
    settings: world.resources.get(DevSettingsResource),
  });
}
