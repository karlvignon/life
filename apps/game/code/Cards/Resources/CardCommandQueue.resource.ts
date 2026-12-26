import type { CardId } from "@/server/src/content/cards/Card.type";
import type { CustomCardCellDraft } from "@/server/src/content/cards/CustomCard";
import type { CellOffset, CellRotation } from "@/server/src/content/grid";
import type { PlayerId } from "@/server/src/content/players";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { CardRules } from "./CardRules.resource";

/**
 * Demande adressée à Cards. Donnée sérialisable : des identifiants et des
 * coordonnées, rien de calculé par l'émetteur. Ni coût ni possession n'y
 * figurent : le serveur les relit dans l'état qui fait autorité.
 */
export type CardCommand =
  | {
      readonly kind: "play-card";
      readonly playerId: PlayerId;
      readonly cardId: CardId;
      /** Case visée : coin haut-gauche du motif orienté. */
      readonly origin: CellOffset;
      readonly rotation: CellRotation;
    }
  | {
      readonly kind: "create-card";
      readonly playerId: PlayerId;
      /** Cellules dessinées ; l'identifiant et le coût sont fixés par Cards. */
      readonly cells: ReadonlyArray<CustomCardCellDraft>;
    }
  | {
      readonly kind: "set-rules";
      readonly rules: Readonly<Partial<CardRules>>;
    };

/** Commandes en attente, appliquées dans leur ordre d'arrivée. */
export class CardCommandQueue {
  private pending: CardCommand[] = [];

  enqueue(command: CardCommand): void {
    this.pending.push(command);
  }

  /** Retire et renvoie toutes les commandes en attente. */
  drain(): ReadonlyArray<CardCommand> {
    const commands = this.pending;
    this.pending = [];
    return commands;
  }
}

export const CardCommandQueueResource = defineResource<CardCommandQueue>(
  "cards.command-queue",
);
