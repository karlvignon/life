import {
  AttributeChangeLogResource,
  ModifierStoreResource,
} from "../../Attributes/main";
import {
  CardCatalogResource,
  CardFacts,
  CardHandComponentType,
  CardRulesResource,
  CreatedCardsResource,
} from "../../Cards/main";
import { CellCommandGatewayResource } from "../../Core/Contracts/Cell.contract";
import {
  PlayerIndexResource,
  StaminaComponentType,
} from "../../Core/Contracts/Player.contract";
import {
  PreSimulationStage,
  SimulationStepResource,
} from "../../Core/Contracts/Simulation.contract";
import { WeatherSnapshotResource } from "../../Core/Contracts/Weather.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { SimulationSpeedResource } from "../../Core/Runtime/RuntimeResources";
import { PickupsResource } from "../../Loots/main";
import { MapFacts, SporesResource, WaypointsResource } from "../../Map/main";
import { ObjectivesResource } from "../../Objectives/main";
import { WeatherOverrideResource } from "../../Weather/main";
import { ReplicationInboxResource } from "../Resources/ReplicationInbox.resource";
import { applyFrame } from "../Storage/Snapshot";
import { NET_SYSTEMS } from "../SystemNames";

/**
 * Fait avancer une réplique : applique, dans l'ordre, les trames reçues de
 * l'autorité depuis la frame précédente. C'est l'horloge du client : il ne
 * produit aucun cycle, il reçoit le dernier.
 *
 * Chez une réplique, ce système est le seul écrivain de l'état de jeu. Il
 * écrit par le port de réplication de chaque feature, jamais directement.
 *
 * Une trame se lit dans l'état que le transport tient à jour : elle porte
 * tout ce qui a changé depuis la précédente, quel que soit le nombre de pas
 * écoulés entre les deux. Aucune ne peut manquer.
 */
export class ReplicationApplySystem implements System {
  readonly name = NET_SYSTEMS.replicationApply;
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = PreSimulationStage.Clock;
  readonly reads = [PlayerIndexResource] as const;
  readonly writes = [
    ReplicationInboxResource,
    SimulationStepResource,
    SimulationSpeedResource,
    StaminaComponentType,
    ObjectivesResource,
    CardHandComponentType,
    CardRulesResource,
    CardCatalogResource,
    CreatedCardsResource,
    WeatherSnapshotResource,
    WeatherOverrideResource,
    // Cellules (Map) et bases d'attributs, par leurs ports de réplication.
    CellCommandGatewayResource,
    SporesResource,
    PickupsResource,
    WaypointsResource,
    AttributeChangeLogResource,
    ModifierStoreResource,
    CardFacts.resource,
    MapFacts.resource,
  ] as const;

  execute({ world }: Parameters<System["execute"]>[0]): void {
    const inbox = world.resources.get(ReplicationInboxResource);
    if (inbox.frames.length === 0) return;
    const frames = inbox.frames.splice(0);
    for (const frame of frames) {
      applyFrame(world, frame);
      inbox.appliedTick = frame.tick;
    }
  }
}
