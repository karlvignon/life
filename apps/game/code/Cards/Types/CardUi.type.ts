import type { CardPowerId } from "@/server/src/content/cards/CardPower";
import type { EventEmitter } from "../../Core/Events/FrameEventQueue";
import type {
  CardId,
  EssenceFamilyId,
  EssenceId,
} from "@/server/src/content/cards/Card.type";
import { GAME_COMMANDS } from "../../Core/Types/Controls.type";

export type CardIntentMap = {
  "card:select": { cardId: CardId };
  /** Retirer de la main une carte créée pendant la partie. */
  "card:discard": { cardId: CardId };
  "card-creator:open": void;
  /** Ouvrir le créateur sur le dessin d'une carte de la main. */
  "card-creator:edit": { cardId: CardId };
  /** Garder ou non la carte dans « Your cards ». */
  "card-creator:save": void;
  "card-creator:close": void;
  /** Famille des prochaines cellules posées dans le créateur. */
  "card-creator:family": { familyId: EssenceFamilyId };
  /** `null` revient à l'essence de la famille. */
  "card-creator:essence": { essenceId: EssenceId | null };
  /** Ajoute ou retire un pouvoir des prochaines cellules. */
  "card-creator:power": { powerId: CardPowerId };
  "card-creator:cell": { x: number; y: number };
  "card-creator:validate": void;
  [GAME_COMMANDS.rotatePlacementClockwise]: void;
};

export type CardEvents = EventEmitter<CardIntentMap>;

export interface CreateButtonsUiLayoutConfig {
  marginBottom?: number;
  buttonGap?: number;
}

export const DEFAULT_CREATE_BUTTONS_UI_LAYOUT: CreateButtonsUiLayoutConfig = {
  marginBottom: 12,
  buttonGap: 8,
};

export const PREVIEW_OPACITY = 0.4;
