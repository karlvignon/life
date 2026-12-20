import type { EssenceId } from "../contracts/Essence";
import type {
  CellBehaviorDefinition,
  CellMapEffectDefinition,
  RelativeEffectTarget,
} from "../contracts/Behavior";
export { BehaviorInheritanceScore } from "../contracts/Behavior";

/** @deprecated Importer EssenceId depuis Core/Contracts. */
export type { EssenceId } from "../contracts/Essence";

/** Identifiants ouverts, validés par les catalogues au bootstrap. */
export type EssenceFamilyId = string;
export type CardId = string;

export interface CardPatternAnnotation {
  readonly x: number;
  readonly y: number;
  readonly label: string;
}

export interface EssenceCatalogEntry {
  readonly id: EssenceFamilyId;
  readonly label: string;
  readonly defaultEssenceId: EssenceId;
}

/** Case occupée d'un motif de carte, relative au coin haut-gauche. */
export interface CardCellDefinition {
  readonly x: number;
  readonly y: number;
  /** Essence assignée à cette case ; celle de la famille quand elle est absente. */
  readonly essenceId?: EssenceId;
}

/** Motif porté par la carte : une grille et ses cases occupées. */
export interface CardPatternDefinition {
  readonly width: number;
  readonly height: number;
  readonly cells: ReadonlyArray<CardCellDefinition>;
}

interface CardDefinitionBase {
  readonly id: CardId;
  readonly familyId: EssenceFamilyId;
  readonly label: string;
  /** Texte de règle déjà rédigé pour la couche de présentation. */
  readonly rulesText?: string;
  readonly flavorText?: string;
  /** Repères purement visuels affichés sur les cases vides du motif. */
  readonly patternAnnotations?: ReadonlyArray<CardPatternAnnotation>;
  readonly behaviors?: ReadonlyArray<CardBehaviorDefinition>;
}

/** Carte dont le motif est dessiné case par case. */
export interface DrawnCardDefinition extends CardDefinitionBase {
  readonly pattern: CardPatternDefinition;
  readonly followsBirthShape?: false;
}

/**
 * Carte « Birth pattern » : son motif et son texte de règle suivent la forme
 * de naissance de sa famille pour la partie en cours.
 */
export interface BirthCardDefinition extends CardDefinitionBase {
  readonly followsBirthShape: true;
  readonly pattern?: undefined;
}

/**
 * Le coût en stamina n'est jamais déclaré : il se calcule depuis le contenu de
 * la carte (voir CardCost.ts).
 */
export type CardDefinition = DrawnCardDefinition | BirthCardDefinition;

export type CardBehaviorDefinition = CellBehaviorDefinition;
export type RelativeCardEffectTarget = RelativeEffectTarget;
export type CardMapEffectDefinition = CellMapEffectDefinition;
