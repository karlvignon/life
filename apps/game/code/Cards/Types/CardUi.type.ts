import type { Essence } from "../../Plants/Components/Essences/Essence.component";
import type { TypedEventBus } from "../../Core/Infrastructure/TypedEventBus";
import type {
  CardId,
  EssenceFamilyId,
} from "../../../../shared/cards/Card.type";
import { GAME_COMMANDS } from "../../Core/Types/Controls.type";

export { BehaviorInheritanceScore } from "../../../../shared/cards/Card.type";

export type {
  CardId,
  EssenceFamilyId,
  EssenceId,
  PatternId,
} from "../../../../shared/cards/Card.type";

export interface EssenceDefinition {
  id: EssenceFamilyId;
  label: string;
  essence: Essence;
}

export type CellCreatorEventMap = {
  "card:select": { cardId: CardId };
  "essence:select": { essenceId: EssenceFamilyId };
  [GAME_COMMANDS.rotatePlacementClockwise]: void;
  "map:clear": void;
};

export type CardEvents = TypedEventBus<CellCreatorEventMap>;

export interface ParentLayoutBounds {
  width: number;
  height: number;
}

export interface CreateButtonsUiLayoutConfig {
  marginBottom?: number;
  buttonGap?: number;
}

export const DEFAULT_CREATE_BUTTONS_UI_LAYOUT: CreateButtonsUiLayoutConfig = {
  marginBottom: 12,
  buttonGap: 8,
};

export const PREVIEW_OPACITY = 0.4;
