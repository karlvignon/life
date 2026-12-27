import type { CardDefinition, EssenceCatalogEntry } from "./Card.type";
import { FIXTURE_SPAWN_CARD } from "./Fixture/spawn.card";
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
import { MUSHROOM_CELL_CARD } from "./Mushroom/cell.card";
import { VITALITY_MUSHROOM_CARD } from "./Mushroom/vitality-mushroom.card";
import { MUSHROOM_SPROUT_CARD } from "./Mushroom/mushroom-sprout.card";
import { MUSHROOM_SPROUT_2_CARD } from "./Mushroom/mushroom-sprout-2.card";
import { TURNING_MUSHROOM_CARD } from "./Mushroom/turning-mushroom.card";
import { FLORA_CELL_CARD } from "./Flora/cell.card";
import { EXPLOSIVE_FLORA_CARD } from "./Flora/explosive-flora.card";
import { POISON_FLORA_CARD } from "./Flora/poison-flora.card";
import { DUPLICATION_FLORA_CARD } from "./Flora/duplication-flora.card";
import { SPORE_FLORA_CARD } from "./Flora/spore-flora.card";
import { SPORE_TRAIL_CARD } from "./Flora/spore-trail.card";
import { TREE_CELL_CARD } from "./Tree/cell.card";
import { GUARDIAN_TREE_CARD } from "./Tree/guardian-tree.card";
import { SPORE_TREE_CARD } from "./Tree/spore-tree.card";
import { LOOT_CARDS } from "./Loot/loot.cards";

export const ESSENCE_DEFINITIONS: ReadonlyArray<EssenceCatalogEntry> =
  Object.freeze([
    { id: "game-of-life", label: "Conway", defaultEssenceId: "game-of-life" },
    { id: "high-life", label: "HighLife", defaultEssenceId: "high-life" },
    { id: "static", label: "Static", defaultEssenceId: "static" },
    { id: "mushroom", label: "Mushroom", defaultEssenceId: "mushroom" },
    { id: "flora", label: "Flora", defaultEssenceId: "flora" },
    { id: "tree", label: "Tree", defaultEssenceId: "tree" },
    {
      id: "fixture",
      label: "Fixture",
      defaultEssenceId: "fixture",
      creatable: false,
    },
  ]);

export const DEFAULT_CARD_SEED_RANGE_VALUE = 3;

/** Catalogue métier ordonné des cartes déclarées dans les dossiers de famille. */
export const CARD_DEFINITIONS: ReadonlyArray<CardDefinition> = Object.freeze([
  FIXTURE_SPAWN_CARD,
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
  MUSHROOM_CELL_CARD,
  VITALITY_MUSHROOM_CARD,
  MUSHROOM_SPROUT_CARD,
  TURNING_MUSHROOM_CARD,
  FLORA_CELL_CARD,
  EXPLOSIVE_FLORA_CARD,
  POISON_FLORA_CARD,
  DUPLICATION_FLORA_CARD,
  SPORE_FLORA_CARD,
  SPORE_TRAIL_CARD,
  TREE_CELL_CARD,
  GUARDIAN_TREE_CARD,
  SPORE_TREE_CARD,
  // En fin de catalogue : le rang des cartes qui précèdent ne bouge pas.
  MUSHROOM_SPROUT_2_CARD,
  ...LOOT_CARDS,
]);
