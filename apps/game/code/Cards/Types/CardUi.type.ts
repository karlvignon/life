import type { BirthShapeId } from "@/shared/contracts/BirthShape";
import type { EventEmitter } from "../../Core/Events/FrameEventQueue";
import type { EssenceDefinition } from "../../Plants/main";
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

/** Famille d'essences proposée dans le sélecteur, avec son essence type. */
export interface EssenceFamily {
  readonly id: EssenceFamilyId;
  readonly label: string;
  readonly essence: Readonly<EssenceDefinition>;
}

export type CellCreatorEventMap = {
  "card:select": { cardId: CardId };
  "essence:select": { essenceId: EssenceFamilyId };
  "birth-shape:select": { familyId: EssenceFamilyId; shapeId: BirthShapeId };
  [GAME_COMMANDS.rotatePlacementClockwise]: void;
  "map:clear": void;
};

export type CardEvents = EventEmitter<CellCreatorEventMap>;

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
