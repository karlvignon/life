import { MAXIMUM_CARD_CAPACITY } from "@/shared/content/loots";
import type { WeatherOverride } from "@/shared/content/weather";
import { CardCommandQueueResource } from "../../Cards/main";
import { DevSettingsResource } from "../../Core/Contracts/DevSettings.contract";
import {
  PlayerIdentityComponentType,
  selectedPlayer,
  SelectedPlayerResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import { SessionRequestsResource } from "../../Core/Runtime/ClientResources";
import { SimulationControlEvents } from "../../Core/Contracts/Simulation.contract";
import { WeatherSnapshotResource } from "../../Core/Contracts/Weather.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { SimulationSpeedResource } from "../../Core/Runtime/RuntimeResources";
import { WeatherOverrideResource, WeatherUiEvents } from "../../Weather/main";
import { DevUiEvents } from "../Resources/DevUiEvents.resource";
import { DevUIPanelStateResource } from "../Resources/DevUIPanelState.resource";
import {
  MAX_OVERRIDE_DEGREES,
  MAX_OVERRIDE_WIND_STRENGTH,
  MIN_OVERRIDE_DEGREES,
  MIN_OVERRIDE_WIND_STRENGTH,
} from "../Types/DevUI.type";
import {
  denormalize,
  editableWeatherOverride,
} from "../Utilities/DevUIViewData";

/**
 * Traduit les intentions du panneau de debug. DevTools ne possède que les
 * drapeaux d'affichage (`DevSettings`) et l'état de ses panneaux, ouverts ou
 * repliés ; tout le reste est une demande adressée au propriétaire : vitesse à
 * Core, règles et cartes données ou retirées à Cards, override à Weather, départ de la partie
 * à l'application.
 */
export class DevUIInputSystem implements System {
  readonly name = "dev-tools.ui-input";
  readonly phase = SystemPhase.Input;
  readonly reads = [
    DevUiEvents.resource,
    SimulationSpeedResource,
    WeatherOverrideResource,
    WeatherSnapshotResource,
    SelectedPlayerResource,
    PlayerIdentityComponentType,
    TeamMembershipComponentType,
  ] as const;
  readonly writes = [
    DevUIPanelStateResource,
    DevSettingsResource,
    SessionRequestsResource,
    SimulationControlEvents.resource,
    CardCommandQueueResource,
    WeatherUiEvents.resource,
  ] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const events = DevUiEvents.of(world);
    const settings = world.resources.get(DevSettingsResource);

    for (const { open } of events.read("panel:toggle")) {
      world.resources.get(DevUIPanelStateResource).open = open;
    }
    for (const { open } of events.read("behaviors:toggle")) {
      world.resources.get(DevUIPanelStateResource).behaviorsOpen = open;
    }
    for (const { capacity } of events.read("behaviors:capacity")) {
      world.resources.get(DevUIPanelStateResource).behaviorCapacity = Math.min(
        MAXIMUM_CARD_CAPACITY,
        Math.max(1, Math.round(capacity)),
      );
    }
    for (const { cardId } of events.read("behavior:give")) {
      world.resources.get(CardCommandQueueResource).enqueue({
        kind: "give-card",
        playerId: selectedPlayer(world).playerId,
        cardId,
        capacity: world.resources.get(DevUIPanelStateResource).behaviorCapacity,
      });
    }
    for (const { cardId } of events.read("behavior:remove")) {
      world.resources.get(CardCommandQueueResource).enqueue({
        kind: "remove-card",
        playerId: selectedPlayer(world).playerId,
        cardId,
      });
    }
    for (const { normalized } of events.read("speed:change")) {
      const { minimum, maximum } = world.resources.get(SimulationSpeedResource);
      SimulationControlEvents.of(world).emit("simulation:set-speed", {
        stepsPerSecond: denormalize(normalized, minimum, maximum),
      });
    }
    for (const { disabled } of events.read("card-stamina-cost:toggle")) {
      world.resources.get(CardCommandQueueResource).enqueue({
        kind: "set-rules",
        rules: { staminaCostsDisabled: disabled },
      });
    }
    for (const { enabled } of events.read("reproductibility-map:toggle")) {
      settings.reproductibilityMapEnabled = enabled;
    }
    for (const { enabled } of events.read("team-colors:toggle")) {
      settings.teamColorsEnabled = enabled;
    }
    if (events.read("game:leave").length > 0) {
      world.resources.get(SessionRequestsResource).leave = true;
    }

    // Les réglages de la frame s'appliquent à l'override affiché, puis
    // partent en une seule demande.
    let override: WeatherOverride | null = null;
    const displayed = (): WeatherOverride =>
      override ??
      editableWeatherOverride(
        world.resources.get(WeatherOverrideResource).value,
        world.resources.get(WeatherSnapshotResource),
      );
    for (const { enabled } of events.read("weather-override:toggle")) {
      override = { ...displayed(), enabled };
    }
    for (const { windStrength } of events.read(
      "weather-override:wind-change",
    )) {
      override = {
        ...displayed(),
        windStrength: denormalize(
          windStrength,
          MIN_OVERRIDE_WIND_STRENGTH,
          MAX_OVERRIDE_WIND_STRENGTH,
        ),
      };
    }
    for (const { degrees } of events.read("weather-override:degrees-change")) {
      override = {
        ...displayed(),
        degrees: denormalize(
          degrees,
          MIN_OVERRIDE_DEGREES,
          MAX_OVERRIDE_DEGREES,
        ),
      };
    }
    if (override) {
      WeatherUiEvents.of(world).emit("weather:override", { override });
    }
  }
}
