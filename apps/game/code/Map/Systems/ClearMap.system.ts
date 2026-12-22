import {
  AttributeChangeLogResource,
  clearAttributes,
} from "../../Attributes/main";
import {
  CellCommandGatewayResource,
  LivingCellTag,
} from "../../Core/Contracts/Cell.contract";
import { PreSimulationStage } from "../../Core/Contracts/Simulation.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { MapFacts, MapUiEvents } from "../Resources/MapEvents.resource";
import { queueDespawnLivingCell } from "../Storage/LivingCellStorage";
import { MAP_SYSTEMS } from "../SystemNames";

/**
 * Vide la carte quand on le lui demande, puis publie le fait : qui tenait un
 * état lié à la carte (une sélection, un aperçu) y réagit de son côté.
 */
export class ClearMapSystem implements System {
  readonly name = MAP_SYSTEMS.clear;
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = PreSimulationStage.Commands;
  readonly reads = [MapUiEvents.resource] as const;
  readonly writes = [
    CellCommandGatewayResource,
    MapFacts.resource,
    // Remise à zéro du moteur d'attributs, par son service.
    AttributeChangeLogResource,
  ] as const;

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    if (MapUiEvents.of(world).read("map:clear").length === 0) return;
    for (const [entity] of world.query(LivingCellTag)) {
      queueDespawnLivingCell(world, commands, entity);
    }
    commands.defer(() => {
      // Une carte vidée repart sans modificateur, même permanent.
      clearAttributes(world);
      // Le fait vaut une fois la carte réellement vide, à la fin de la phase.
      MapFacts.of(world).emit("map:cleared", undefined);
    });
  }
}
