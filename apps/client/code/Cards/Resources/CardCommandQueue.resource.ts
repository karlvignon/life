import type { CardId } from "@/shared/content/cards/Card.type";
import type { CustomCardCellDraft } from "@/shared/content/cards/CustomCard";
import type { CellOffset } from "@/shared/content/map/grid";
import type { PlayerId } from "@/shared/content/players";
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
      /** Case visée : coin haut-gauche du motif. */
      readonly origin: CellOffset;
    }
  | {
      readonly kind: "create-card";
      readonly playerId: PlayerId;
      /** Cellules dessinées ; l'identifiant et le coût sont fixés par Cards. */
      readonly cells: ReadonlyArray<CustomCardCellDraft>;
      /**
       * Carte de la main dont ce dessin est parti : remplacée si le joueur
       * l'a créée pendant la partie, copiée sinon.
       */
      readonly editedCardId?: CardId;
      /** Vrai : garder aussi la carte dans « Your cards », après la partie. */
      readonly save?: boolean;
    }
  | {
      /** Retire de la main une carte créée pendant la partie. */
      readonly kind: "discard-card";
      readonly playerId: PlayerId;
      readonly cardId: CardId;
    }
  | {
      /** Réglage : se donner un exemplaire neuf d'une carte behavior. */
      readonly kind: "give-card";
      readonly playerId: PlayerId;
      readonly cardId: CardId;
      readonly capacity: number;
    }
  | {
      /** Réglage : retirer une carte behavior de sa main, sans la jouer. */
      readonly kind: "remove-card";
      readonly playerId: PlayerId;
      readonly cardId: CardId;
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
