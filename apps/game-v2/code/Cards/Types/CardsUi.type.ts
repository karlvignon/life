import type { CardId } from "@/shared/content/cards/CardCatalog.type";
import type { GridRotation } from "@/shared/content/map/grid";
import type { CardEvents } from "@/client/code/Cards/Types/CardUi.type";
import type { PlayNotice } from "@/client/code/Cards/Utilities/PlayNotice";
import type { CardViewData } from "@/client/code/Cards/Utilities/presentCard";
import type { CardCreatorViewData } from "@/client/code/Cards/Utilities/presentCardCreator";
import type { EventEmitter } from "@/client/code/Core/Events/FrameEventQueue";
import type { Message } from "@/client/code/Core/I18n/Message";
import type { MapIntentMap } from "@/client/code/Map/main";
import type { ViewStore } from "../../Core/Utilities/ViewStore";

/** Une carte de la main, telle que l'interface la dessine. */
export interface HandCardViewModel {
  readonly data: CardViewData;
  /** Le créateur sait la redessiner. */
  readonly editable: boolean;
  /**
   * Vrai pour une carte créée pendant la partie : elle peut être retirée.
   * Faux : le joueur est entré avec, elle est verrouillée.
   */
  readonly own: boolean;
}

/** La main du joueur actif et l'état de sa pose. */
export interface CardHandViewModel {
  readonly cards: ReadonlyArray<HandCardViewModel>;
  readonly selectedCardId: CardId | null;
  /** Orientation dans laquelle la carte sélectionnée se poserait. */
  readonly rotation: GridRotation;
  /** Nom de la touche qui tourne la pose. */
  readonly rotationShortcut: Message;
}

/**
 * Ce que l'interface des cartes lit et peut demander : les modèles de vue
 * publiés par `cards.render` et `cards.creator-render`, et les files où
 * déposer ses intentions.
 */
export interface CardsUi {
  readonly hand: ViewStore<CardHandViewModel>;
  /** Ce qu'il est advenu de la dernière carte ; `null` : rien à dire. */
  readonly notice: ViewStore<PlayNotice | null>;
  /** Le créateur de carte, tant qu'il est ouvert ; `null` : il est fermé. */
  readonly creator: ViewStore<CardCreatorViewData | null>;
  readonly events: CardEvents;
  readonly mapEvents: EventEmitter<MapIntentMap>;
}
