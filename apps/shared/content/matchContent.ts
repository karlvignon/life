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
import type { CardDefinition, CardId } from "./cards/Card.type";
import { CardCatalog } from "./cards/CardCatalog";
import { isCardPlayableOn } from "./cards/CardPatterns";
import { cardPowersOf } from "./cards/CardPower";
import { allEssenceCellBehaviors } from "./cards/EssenceBehaviors";
import { seedRangeBehavior } from "./cards/SeedRange";
import type { GridKind } from "./map/grid";
import { DEFAULT_GRID_KIND } from "./map/mapGrid";
import { PlantsBalance, type PlantsBalanceConfig } from "./plantsBalance";

/**
 * Contenu d'une partie : les catalogues résolus avec son équilibrage et pour
 * son type de grille. Deux parties lancées avec les mêmes réglages ont le
 * même contenu ; les cartes que les joueurs créent s'ajoutent ensuite au
 * catalogue de cartes.
 *
 * Ce qui vise des cases (pouvoirs, formes de naissance, règles d'évolution)
 * est écrit une fois par type de grille, sous les mêmes identifiants : une
 * cellule porte l'identifiant, la partie y lit la version de sa grille.
 */
export interface MatchContent {
  readonly gridKind: GridKind;
  readonly behaviors: BehaviorCatalog;
  readonly essences: EssenceCatalog;
  readonly balance: PlantsBalance;
  readonly cards: CardCatalog;
  /**
   * Cartes du jeu qui n'ont pas de motif pour ce type de grille : elles ne
   * sont pas au catalogue de la partie, et n'entrent dans aucune main.
   */
  readonly unplayableCardIds: ReadonlySet<CardId>;
}

/**
 * Comportements que le contenu des cartes ajoute aux intégrés, sur ce type
 * de grille : les pouvoirs, la portée de semis des cartes créées, et ce que
 * déclarent ces cartes, pour celles qui s'y jouent. Le moteur et le client
 * montent leur catalogue avec la même liste.
 */
export function cardContentBehaviors(
  definitions: ReadonlyArray<Readonly<CardDefinition>>,
  gridKind: GridKind,
): ReadonlyArray<Readonly<CellBehaviorDefinition>> {
  const powers = cardPowersOf(gridKind).map(({ behavior }) => behavior);
  return [
    // Tous les pouvoirs sont connus dès le lancement : une carte créée en
    // cours de partie peut donner n'importe lequel à ses cellules.
    ...powers,
    // Portée de semis des cartes créées, même si aucune carte intégrée ne
    // la déclarait.
    seedRangeBehavior(DEFAULT_CARD_SEED_RANGE_VALUE),
    ...definitions
      .filter((definition) => isCardPlayableOn(definition, gridKind))
      .flatMap(({ behaviors }) => behaviors ?? []),
    // Ce que le jeu écrit pour ce type de grille fait foi : une carte
    // intégrée nomme la version carrée d'un pouvoir ou d'une suite, et c'est
    // celle de la grille de la partie qui s'applique, sous le même
    // identifiant. Redite ici, elle remplace sans changer de rang.
    ...powers,
    ...allEssenceCellBehaviors(gridKind),
  ];
}

export function createMatchContent(
  balanceConfig: PlantsBalanceConfig = {},
  /** Comportements que des cellules peuvent porter, en plus de ceux des cartes. */
  extraBehaviors: ReadonlyArray<Readonly<CellBehaviorDefinition>> = [],
  gridKind: GridKind = DEFAULT_GRID_KIND,
): MatchContent {
  const definitions = CARD_DEFINITIONS.filter((definition) =>
    isCardPlayableOn(definition, gridKind),
  );
  const behaviors = createBehaviorCatalog(
    [...cardContentBehaviors(definitions, gridKind), ...extraBehaviors],
    gridKind,
  );
  const essences = createEssenceCatalog(behaviors);
  const balance = new PlantsBalance(balanceConfig);
  const cards = new CardCatalog(essences, {
    definitions,
    birthShapeOf: (familyId) => balance.getBirthShape(familyId),
    gridKind,
  });
  const unplayableCardIds: ReadonlySet<CardId> = new Set(
    CARD_DEFINITIONS.filter(
      (definition) => !isCardPlayableOn(definition, gridKind),
    ).map(({ id }) => id),
  );
  return Object.freeze({
    gridKind,
    behaviors,
    essences,
    balance,
    cards,
    unplayableCardIds,
  });
}
