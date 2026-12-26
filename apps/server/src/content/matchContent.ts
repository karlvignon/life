import type { CellBehaviorDefinition } from "./behaviors";
import {
  createBehaviorCatalog,
  type BehaviorCatalog,
} from "./catalogs/BehaviorCatalog";
import {
  createEssenceCatalog,
  type EssenceCatalog,
} from "./catalogs/EssenceCatalog";
import {
  CARD_DEFINITIONS,
  DEFAULT_CARD_SEED_RANGE_VALUE,
} from "./cards/Card.catalog";
import { CardCatalog } from "./cards/CardCatalog";
import { CARD_POWERS } from "./cards/CardPower";
import { seedRangeBehavior } from "./cards/SeedRange";
import { PlantsBalance, type PlantsBalanceConfig } from "./plantsBalance";

/**
 * Contenu d'une partie : les catalogues résolus avec son équilibrage. Deux
 * parties lancées avec les mêmes réglages ont le même contenu ; les cartes
 * que les joueurs créent s'ajoutent ensuite au catalogue de cartes.
 */
export interface MatchContent {
  readonly behaviors: BehaviorCatalog;
  readonly essences: EssenceCatalog;
  readonly balance: PlantsBalance;
  readonly cards: CardCatalog;
}

export function createMatchContent(
  balanceConfig: PlantsBalanceConfig = {},
  /** Comportements que des cellules peuvent porter, en plus de ceux des cartes. */
  extraBehaviors: ReadonlyArray<Readonly<CellBehaviorDefinition>> = [],
): MatchContent {
  const behaviors = createBehaviorCatalog([
    // Tous les pouvoirs sont connus dès le lancement : une carte créée en
    // cours de partie peut donner n'importe lequel à ses cellules.
    ...CARD_POWERS.map(({ behavior }) => behavior),
    // Portée de semis des cartes créées, même si aucune carte intégrée ne
    // la déclarait.
    seedRangeBehavior(DEFAULT_CARD_SEED_RANGE_VALUE),
    ...CARD_DEFINITIONS.flatMap(({ behaviors }) => behaviors ?? []),
    ...extraBehaviors,
  ]);
  const essences = createEssenceCatalog(behaviors);
  const balance = new PlantsBalance(balanceConfig);
  const cards = new CardCatalog(essences, {
    definitions: CARD_DEFINITIONS,
    birthShapeOf: (familyId) => balance.getBirthShape(familyId),
  });
  return Object.freeze({ behaviors, essences, balance, cards });
}
