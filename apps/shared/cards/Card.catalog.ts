import type {
  CardDefinition,
  CardId,
  CardPatternId,
  EssenceCatalogEntry,
  EssenceFamilyId,
  PatternId,
} from "./Card.type";
import { GAME_OF_LIFE_START_CARD } from "./GameOfLife/start.card";
import { GAME_OF_LIFE_GENESIS_CARD } from "./GameOfLife/genesis.card";
import { GAME_OF_LIFE_GLIDER_CARD } from "./GameOfLife/glider.card";
import { GAME_OF_LIFE_LWSS_CARD } from "./GameOfLife/lwss.card";
import { GAME_OF_LIFE_MWSS_CARD } from "./GameOfLife/mwss.card";
import { GAME_OF_LIFE_BLINKER_CARD } from "./GameOfLife/blinker.card";
import { GAME_OF_LIFE_TOAD_CARD } from "./GameOfLife/toad.card";
import { GAME_OF_LIFE_REPLICATOR_CARD } from "./GameOfLife/replicator.card";
import { GAME_OF_LIFE_CELL_CARD } from "./GameOfLife/cell.card";
import { HIGH_LIFE_START_CARD } from "./HighLife/start.card";
import { HIGH_LIFE_GENESIS_CARD } from "./HighLife/genesis.card";
import { HIGH_LIFE_GLIDER_CARD } from "./HighLife/glider.card";
import { HIGH_LIFE_LWSS_CARD } from "./HighLife/lwss.card";
import { HIGH_LIFE_MWSS_CARD } from "./HighLife/mwss.card";
import { HIGH_LIFE_BLINKER_CARD } from "./HighLife/blinker.card";
import { HIGH_LIFE_TOAD_CARD } from "./HighLife/toad.card";
import { HIGH_LIFE_REPLICATOR_CARD } from "./HighLife/replicator.card";
import { HIGH_LIFE_CELL_CARD } from "./HighLife/cell.card";
import { STATIC_START_CARD } from "./Static/start.card";
import { STATIC_CELL_CARD } from "./Static/cell.card";
import { MUSHROOM_START_CARD } from "./Mushroom/start.card";
import { MUSHROOM_CELL_CARD } from "./Mushroom/cell.card";
import { VITALITY_MUSHROOM_CARD } from "./Mushroom/vitality-mushroom.card";
import { MUSHROOM_HORIZONTAL_LINE_CARD } from "./Mushroom/horizontal-line.card";
import { MUSHROOM_BIRTH_CARD } from "./Mushroom/mushroom-birth.card";
import { MUSHROOM_SPROUT_CARD } from "./Mushroom/mushroom-sprout.card";
import { HEAL_MUSHROOM_CARD } from "./Mushroom/heal-mushroom.card";
import { TURNING_MUSHROOM_CARD } from "./Mushroom/turning-mushroom.card";
import { FLORA_START_CARD } from "./Flora/start.card";
import { FLORA_CELL_CARD } from "./Flora/cell.card";
import { FLORA_BIRTH_CARD } from "./Flora/flora-birth.card";
import { EXPLOSIVE_FLORA_CARD } from "./Flora/explosive-flora.card";
import { POISON_FLORA_CARD } from "./Flora/poison-flora.card";
import { DUPLICATION_FLORA_CARD } from "./Flora/duplication-flora.card";
import { TREE_START_CARD } from "./Tree/start.card";
import { TREE_CELL_CARD } from "./Tree/cell.card";
import { TREE_FIVE_CELL_CROSS_CARD } from "./Tree/five-cell-cross.card";
import { TREE_BIRTH_CARD } from "./Tree/tree-birth.card";

export const ESSENCE_DEFINITIONS: ReadonlyArray<EssenceCatalogEntry> =
  Object.freeze([
    { id: "game-of-life", label: "Conway", defaultEssenceId: "game-of-life" },
    { id: "high-life", label: "HighLife", defaultEssenceId: "high-life" },
    { id: "static", label: "Static", defaultEssenceId: "static" },
    { id: "mushroom", label: "Mushroom", defaultEssenceId: "mushroom" },
    { id: "flora", label: "Flora", defaultEssenceId: "flora" },
    { id: "tree", label: "Tree", defaultEssenceId: "tree" },
  ]);

export const DEFAULT_CARD_SEED_RANGE_VALUE = 3;

/** Catalogue métier ordonné des cartes déclarées dans les dossiers de famille. */
export const CARD_DEFINITIONS: ReadonlyArray<CardDefinition> = Object.freeze([
  GAME_OF_LIFE_START_CARD,
  GAME_OF_LIFE_GENESIS_CARD,
  GAME_OF_LIFE_GLIDER_CARD,
  GAME_OF_LIFE_LWSS_CARD,
  GAME_OF_LIFE_MWSS_CARD,
  GAME_OF_LIFE_BLINKER_CARD,
  GAME_OF_LIFE_TOAD_CARD,
  GAME_OF_LIFE_REPLICATOR_CARD,
  GAME_OF_LIFE_CELL_CARD,
  HIGH_LIFE_START_CARD,
  HIGH_LIFE_GENESIS_CARD,
  HIGH_LIFE_GLIDER_CARD,
  HIGH_LIFE_LWSS_CARD,
  HIGH_LIFE_MWSS_CARD,
  HIGH_LIFE_BLINKER_CARD,
  HIGH_LIFE_TOAD_CARD,
  HIGH_LIFE_REPLICATOR_CARD,
  HIGH_LIFE_CELL_CARD,
  STATIC_START_CARD,
  STATIC_CELL_CARD,
  MUSHROOM_START_CARD,
  MUSHROOM_CELL_CARD,
  VITALITY_MUSHROOM_CARD,
  MUSHROOM_HORIZONTAL_LINE_CARD,
  MUSHROOM_BIRTH_CARD,
  MUSHROOM_SPROUT_CARD,
  HEAL_MUSHROOM_CARD,
  TURNING_MUSHROOM_CARD,
  FLORA_START_CARD,
  FLORA_CELL_CARD,
  FLORA_BIRTH_CARD,
  EXPLOSIVE_FLORA_CARD,
  POISON_FLORA_CARD,
  DUPLICATION_FLORA_CARD,
  TREE_START_CARD,
  TREE_CELL_CARD,
  TREE_FIVE_CELL_CROSS_CARD,
  TREE_BIRTH_CARD,
]);

export function createCardId(
  familyId: EssenceFamilyId,
  patternId: CardPatternId,
): CardId {
  return `${familyId}:${patternId}`;
}

export function getCardDefinition(
  familyId: EssenceFamilyId,
  patternId: PatternId,
): CardDefinition | undefined {
  return CARD_DEFINITIONS.find(
    (definition) =>
      definition.familyId === familyId && definition.patternId === patternId,
  );
}
