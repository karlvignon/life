import { WeatherSnapshotResource } from "@/client/code/Core/Contracts/Weather.contract";
import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { WeatherViewResource } from "../Resources/WeatherView.resource";

/**
 * Publie la météo du cycle courant. La réplication ne remplace le snapshot
 * que s'il change : le publier tel quel ne réveille l'interface qu'alors.
 */
export class WeatherPanelRenderSystem implements System {
  readonly name = "weather.panel-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [WeatherSnapshotResource] as const;
  readonly writes = [WeatherViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    world.resources
      .get(WeatherViewResource)
      .ui.weather.set(world.resources.get(WeatherSnapshotResource));
  }
}
