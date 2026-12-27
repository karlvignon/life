import { BLIND_SEEDING_BEHAVIOR } from "../behaviors";
import type { CardDefinition } from "../cards/Card.type";
import { cardPattern } from "../cards/CardPattern";
import {
  DUPLICATION_POWER,
  HEAL_POWER,
  POISON_POWER,
} from "../cards/CardPower";
import {
  seedRangeBehavior,
  STARTING_SEED_RANGE_VALUE,
} from "../cards/SeedRange";

/**
 * Cartes des tests de règles. Poser un motif de plusieurs cellules, le
 * tourner, le faire naître ou soigner se vérifie avec des cartes que
 * l'équilibrage du jeu n'offre pas forcément : ces tests jouent celles-ci,
 * avec leur propre barème, et un changement de prix ne les touche pas.
 *
 * Un fichier de test les prend avec ces deux lignes :
 *
 *   vi.mock(".../content/cards/CardCostTable", () =>
 *     import(".../content/Testing/ruleCardCosts"));
 *   vi.mock(".../content/cards/Card.catalog", async (original) =>
 *     (await import(".../content/Testing/ruleCards")).withRuleCards(
 *       await original()));
 */
const behaviors = Object.freeze([seedRangeBehavior(3)]);

/** La carte d'une famille à forme de naissance : ce motif. */
const birthCard = (familyId: string): CardDefinition => ({
  id: `${familyId}:${familyId}-birth`,
  familyId,
  label: "Birth pattern",
  followsBirthShape: true,
  inStartingHand: true,
  behaviors,
});

/**
 * Une carte par famille qui se pose sans portée de semis : un test ouvre sa
 * carte avec elle, là où une partie part des spawns de ses joueurs.
 */
const startCard = (familyId: string): CardDefinition => ({
  id: `${familyId}:start`,
  familyId,
  patterns: { square: cardPattern("x=1;y=1;cells=1") },
  label: "START",
  behaviors: [
    seedRangeBehavior(STARTING_SEED_RANGE_VALUE),
    BLIND_SEEDING_BEHAVIOR,
  ],
});

const bloomCell = (x: number, y: number, powers: typeof BLOOM_ROW) => ({
  cell: { x, y, behaviors: powers.map(({ behavior }) => behavior) },
  annotation: {
    x,
    y,
    label: powers.map(({ glyph }) => glyph).join(""),
    powerIds: powers.map(({ id }) => id),
  },
});
const BLOOM_ROW = [DUPLICATION_POWER, POISON_POWER];
/** Une rangée de trois fleurs à deux pouvoirs, une fleur à un seul dessous. */
const BLOOM = [
  bloomCell(0, 1, BLOOM_ROW),
  bloomCell(1, 1, BLOOM_ROW),
  bloomCell(2, 1, BLOOM_ROW),
  bloomCell(1, 2, [POISON_POWER]),
];

export const RULE_CARDS: ReadonlyArray<CardDefinition> = [
  {
    id: "mushroom:horizontal-line",
    familyId: "mushroom",
    patterns: { square: cardPattern("x=3;y=1;cells=111") },
    label: "Horizontal line",
    behaviors,
  },
  birthCard("mushroom"),
  {
    id: "mushroom:heal-mushroom",
    familyId: "mushroom",
    patterns: { square: cardPattern("x=3;y=3;cells=000101010") },
    label: "HealMushroom",
    behaviors: [...behaviors, HEAL_POWER.behavior],
  },
  birthCard("flora"),
  {
    id: "flora:toxic-bloom",
    familyId: "flora",
    patterns: {
      square: {
        width: 3,
        height: 3,
        cells: BLOOM.map(({ cell }) => cell),
        annotations: BLOOM.map(({ annotation }) => annotation),
      },
    },
    label: "ToxicBloom",
    behaviors,
    inStartingHand: true,
  },
  {
    id: "tree:five-cell-cross",
    familyId: "tree",
    patterns: { square: cardPattern("x=3;y=3;cells=010111010") },
    label: "5-cell cross",
    behaviors,
  },
  {
    id: "tree:four-corners",
    familyId: "tree",
    patterns: { square: cardPattern("x=3;y=3;cells=101000101") },
    label: "4 corners",
    behaviors,
    inStartingHand: true,
  },
  startCard("mushroom"),
  startCard("flora"),
  startCard("tree"),
];

/** Le module `Card.catalog`, avec ces cartes en plus de celles du jeu. */
export function withRuleCards<
  Module extends { CARD_DEFINITIONS: ReadonlyArray<CardDefinition> },
>(module: Module): Module {
  return {
    ...module,
    CARD_DEFINITIONS: [...module.CARD_DEFINITIONS, ...RULE_CARDS],
  };
}
