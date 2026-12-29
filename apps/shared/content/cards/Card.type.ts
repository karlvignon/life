import type { EssenceId } from "../essences";
import type { CellBehaviorDefinition } from "../behaviors";
import type { EffectTarget } from "../effects";
import type { GridKind } from "../map/grid";
export { BehaviorInheritanceScore } from "../behaviors";

/** @deprecated Importer EssenceId depuis Core/Contracts. */
export type { EssenceId } from "../essences";

/** Identifiants ouverts, validés par les catalogues au bootstrap. */
export type EssenceFamilyId = string;
export type CardId = string;

export interface CardPatternAnnotation {
  readonly x: number;
  readonly y: number;
  readonly label: string;
  /**
   * Pouvoirs que porte la case, quand c'est ce que le repère signale : un
   * affichage peut alors montrer leurs icônes au lieu du texte.
   */
  readonly powerIds?: ReadonlyArray<string>;
}

export interface EssenceCatalogEntry {
  readonly id: EssenceFamilyId;
  readonly label: string;
  readonly defaultEssenceId: EssenceId;
  /**
   * Faux pour une famille dont les cartes se jouent mais que les joueurs ne
   * peuvent pas choisir en créant une carte. Vrai par défaut.
   */
  readonly creatable?: boolean;
}

/** Case occupée d'un motif de carte, relative au coin haut-gauche. */
export interface CardCellDefinition {
  readonly x: number;
  readonly y: number;
  /**
   * Essence de cette case ; celle de la famille de la carte quand elle est
   * absente. L'essence d'une autre famille fait de la case une cellule de
   * cette famille.
   */
  readonly essenceId?: EssenceId;
  /** Comportements portés par cette seule case, en plus de ceux de la carte. */
  readonly behaviors?: ReadonlyArray<CardBehaviorDefinition>;
}

/**
 * Motif porté par la carte : un cadre et ses cases occupées. Les cases sont
 * des décalages depuis le coin du cadre, dans le repère de la grille pour
 * laquelle le motif est dessiné.
 */
export interface CardPatternDefinition {
  readonly width: number;
  readonly height: number;
  readonly cells: ReadonlyArray<CardCellDefinition>;
  /** Repères purement visuels affichés sur des cases du motif. */
  readonly annotations?: ReadonlyArray<CardPatternAnnotation>;
}

/**
 * Les motifs d'une carte : un par type de grille sur lequel elle se joue. Une
 * carte sans motif pour le type de grille d'une partie n'y est pas jouable,
 * sauf si elle ne pose qu'une cellule : un tel motif vaut pour toute grille
 * (`cardPatternOf`).
 */
export type CardPatterns = Readonly<
  Partial<Record<GridKind, CardPatternDefinition>>
>;

/**
 * Un texte de règle : le même partout, ou un par type de grille quand il
 * nomme des cases (voisines, directions).
 */
export type CardRulesText =
  string | Readonly<Partial<Record<GridKind, string>>>;

/**
 * Greffe : la carte ne pose aucune cellule, elle donne ce pouvoir à une
 * cellule vivante d'une famille qui l'accepte (`CardPowerDefinition.familyIds`).
 */
export interface CardGraftDefinition {
  readonly powerId: string;
}

interface CardDefinitionBase {
  readonly id: CardId;
  readonly familyId: EssenceFamilyId;
  readonly label: string;
  /** Texte de règle déjà rédigé pour la couche de présentation. */
  readonly rulesText?: CardRulesText;
  readonly flavorText?: string;
  readonly behaviors?: ReadonlyArray<CardBehaviorDefinition>;
  /** Carte à usage unique : elle quitte la main une fois jouée. */
  readonly consumable?: boolean;
  /** Carte de loot : elle se gagne en partie et n'entre dans aucun deck. */
  readonly loot?: boolean;
  /** Carte donnée à chaque joueur dans sa main de départ. */
  readonly inStartingHand?: boolean;
  /**
   * Carte behavior : elle se joue sur une cellule vivante, et son motif d'une
   * case n'est que la case visée. Absente pour une carte qui pose des cellules.
   */
  readonly graft?: CardGraftDefinition;
  /**
   * Capacité de la carte ; 1 par défaut. Celle d'une carte behavior étend sa
   * zone (`Card.graftRange`) et multiplie son prix.
   */
  readonly capacity?: number;
  /**
   * Générations auxquelles se transmettent les pouvoirs que donne la carte,
   * à la place de ce que chacun déclare : 0 pour jamais, -1 pour toujours.
   * Ne touche qu'aux pouvoirs, pas à la portée de semis.
   */
  readonly powerGenerations?: number;
}

/** Carte dont le motif est dessiné case par case. */
export interface DrawnCardDefinition extends CardDefinitionBase {
  readonly patterns: CardPatterns;
  readonly followsBirthShape?: false;
}

/**
 * Carte « Birth pattern » : son motif et son texte de règle suivent la forme
 * de naissance de sa famille pour la partie en cours.
 */
export interface BirthCardDefinition extends CardDefinitionBase {
  readonly followsBirthShape: true;
  readonly patterns?: undefined;
}

/**
 * Le coût en stamina n'est jamais déclaré : il se calcule depuis le contenu de
 * la carte (voir CardCost.ts).
 */
export type CardDefinition = DrawnCardDefinition | BirthCardDefinition;

export type CardBehaviorDefinition = CellBehaviorDefinition;
export type CardEffectTarget = EffectTarget;
