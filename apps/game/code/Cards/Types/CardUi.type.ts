import type { BirthShapeId } from "@/shared/contracts/BirthShape";
import type { EventEmitter } from "../../Core/Events/FrameEventQueue";
import type { EssenceDefinition } from "../../Plants/main";
import type {
  CardId,
  EssenceFamilyId,
  EssenceId,
} from "../../../../shared/cards/Card.type";
import { GAME_COMMANDS } from "../../Core/Types/Controls.type";

export { BehaviorInheritanceScore } from "../../../../shared/cards/Card.type";

export type {
  CardId,
  EssenceFamilyId,
  EssenceId,
} from "../../../../shared/cards/Card.type";

/** Famille d'essences proposée dans le sélecteur, avec son essence type. */
export interface EssenceFamily {
  readonly id: EssenceFamilyId;
  readonly label: string;
  readonly essence: Readonly<EssenceDefinition>;
  /** Essences qu'une carte créée peut assigner à ses cases, en plus. */
  readonly assignableEssences: ReadonlyArray<Readonly<EssenceDefinition>>;
}

export type CellCreatorEventMap = {
  "card:select": { cardId: CardId };
  "essence:select": { essenceId: EssenceFamilyId };
  "birth-shape:select": { familyId: EssenceFamilyId; shapeId: BirthShapeId };
  "card-creator:open": void;
  "card-creator:close": void;
  "card-creator:family": { familyId: EssenceFamilyId };
  /** `null` revient à l'essence de la famille. */
  "card-creator:essence": { essenceId: EssenceId | null };
  "card-creator:cell": { x: number; y: number };
  "card-creator:validate": void;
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
