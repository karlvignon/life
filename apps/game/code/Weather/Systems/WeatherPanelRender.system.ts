import { WeatherSnapshotResource } from "@/client/code/Core/Contracts/Weather.contract";
import type { System } from "@/client/code/Core/ECS/System";
import { SystemPhase } from "@/client/code/Core/ECS/System";
import { layoutUiLayer } from "../../Core/view";
import { ScreenSizeResource } from "@/client/code/Core/Runtime/ClientResources";
import { WeatherPanelViewResource } from "../Resources/WeatherPanelView.resource";

export class WeatherPanelRenderSystem implements System {
  readonly name = "weather.panel-render";
  readonly phase = SystemPhase.Render;
  readonly reads = [WeatherSnapshotResource, ScreenSizeResource] as const;
  readonly writes = [WeatherPanelViewResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const view = world.resources.get(WeatherPanelViewResource);
    const screen = world.resources.get(ScreenSizeResource);
    const snapshot = world.resources.get(WeatherSnapshotResource);

    if (view.renderedSnapshot !== snapshot) {
      view.panel.syncWeather(snapshot);
      view.renderedSnapshot = snapshot;
    }
    if (view.renderedScreenRevision !== screen.revision) {
      layoutUiLayer(view.layer, screen);
      view.panel.layoutWithinParent(screen);
      view.renderedScreenRevision = screen.revision;
    }
  }
}
