import {
  CellCommandGatewayResource,
  CellGridResource,
} from "../../Core/Contracts/Cell.contract";
import {
  PlayerIndexResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import { PreSimulationStage } from "../../Core/Contracts/Simulation.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { ModifierStoreResource } from "../../Attributes/main";
import { MAP_SYSTEMS } from "../../Map/main";
import { StaminaLedgerResource } from "../../Player/main";
import { CardHandComponentType } from "../Components/CardHand.component";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import { CardCommandQueueResource } from "../Resources/CardCommandQueue.resource";
import { CardFacts } from "../Resources/CardFacts.resource";
import { CardRulesResource } from "../Resources/CardRules.resource";
import { createPlayerCard } from "../Storage/CardCreation";
import { playCard } from "../Storage/CardPlay";
import { CARDS_SYSTEMS } from "../SystemNames";

/**
 * Seul point d'entrée des demandes faites à Cards : jouer une carte, en créer
 * une, changer une règle. Les commandes s'appliquent dans leur ordre
 * d'arrivée, et chacune se conclut par un fait (`CardFacts`).
 *
 * Jouer une carte traverse trois propriétaires dans un seul `CommandBuffer` :
 * la main (Cards), la pose (Map), la stamina (Player). Les trois valent
 * ensemble, ou pas du tout.
 */
export class CardCommandsSystem implements System {
  readonly name = CARDS_SYSTEMS.commands;
  readonly phase = SystemPhase.PreSimulation;
  readonly priority = PreSimulationStage.Commands;
  // Une carte posée puis vidée dans la même frame : la pose passe d'abord.
  readonly before = [MAP_SYSTEMS.clear] as const;
  readonly reads = [
    PlayerIndexResource,
    TeamMembershipComponentType,
    CellGridResource,
    // Portée de semis : un attribut lu par la règle de pose de Map.
    ModifierStoreResource,
  ] as const;
  readonly writes = [
    CardCommandQueueResource,
    CardCatalogResource,
    CardRulesResource,
    CardHandComponentType,
    CardFacts.resource,
    // Dépense de stamina (Player) et naissance des cellules (Map).
    StaminaLedgerResource,
    CellCommandGatewayResource,
  ] as const;

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const queue = world.resources.get(CardCommandQueueResource);
    const facts = CardFacts.of(world);
    for (const command of queue.drain()) {
      switch (command.kind) {
        case "play-card": {
          const { playerId, cardId } = command;
          const result = playCard(world, commands, command);
          // Le fait suit le sort de la pose : rien n'est annoncé si la
          // phase échoue.
          commands.defer(() => {
            if (result.accepted) {
              facts.emit("card:played", { playerId, cardId });
            } else {
              facts.emit("card:play-rejected", {
                playerId,
                cardId,
                reason: result.reason,
              });
            }
          });
          break;
        }
        case "create-card": {
          const { playerId } = command;
          commands.defer(() => {
            const result = createPlayerCard(world, command);
            if (result.accepted) {
              facts.emit("card:created", { playerId, cardId: result.cardId });
            } else {
              facts.emit("card:create-rejected", {
                playerId,
                reason: result.reason,
              });
            }
          });
          break;
        }
        case "set-rules": {
          const { rules } = command;
          commands.defer(() => {
            Object.assign(world.resources.get(CardRulesResource), rules);
          });
          break;
        }
      }
    }
  }
}
