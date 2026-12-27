import { CardCommandQueueResource } from "../../Cards/main";
import {
  PreSimulationStage,
  SimulationControlEvents,
} from "../../Core/Contracts/Simulation.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { MapUiEvents } from "../../Map/main";
import { WeatherUiEvents } from "../../Weather/main";
import { CommandOutboxResource } from "../Resources/CommandOutbox.resource";
import { NET_SYSTEMS } from "../SystemNames";

/**
 * Ramasse ce que le joueur local a demandé pendant la frame et le met en
 * partance pour le serveur. Le client n'applique aucune de ces demandes :
 * les commandes du moteur le font (`apps/server/src/engine/commands`), et
 * leur résultat revient par la réplication.
 */
export class CommandUplinkSystem implements System {
  readonly name = NET_SYSTEMS.commandUplink;
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = PreSimulationStage.Commands;
  readonly reads = [
    MapUiEvents.resource,
    SimulationControlEvents.resource,
    WeatherUiEvents.resource,
  ] as const;
  readonly writes = [CardCommandQueueResource, CommandOutboxResource] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const outbox = world.resources.get(CommandOutboxResource);
    outbox.push(...world.resources.get(CardCommandQueueResource).drain());
    if (MapUiEvents.of(world).read("map:clear").length > 0) {
      outbox.push({ kind: "clear-map" });
    }
    for (const { playerId, position } of MapUiEvents.of(world).read(
      "map:set-waypoint",
    )) {
      outbox.push({ kind: "set-waypoint", playerId, position });
    }
    for (const { stepsPerSecond } of SimulationControlEvents.of(world).read(
      "simulation:set-speed",
    )) {
      outbox.push({ kind: "set-speed", stepsPerSecond });
    }
    for (const { override } of WeatherUiEvents.of(world).read(
      "weather:override",
    )) {
      outbox.push({ kind: "weather-override", override });
    }
  }
}
