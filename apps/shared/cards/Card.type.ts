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
export type PatternId = string;
export type CardPatternId = string;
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

export interface CardDefinition {
  readonly familyId: EssenceFamilyId;
  /** Variante concrète ; utilise celle de la famille quand elle est absente. */
  readonly essenceId?: EssenceId;
  readonly patternId: CardPatternId;
  readonly label: string;
  readonly staminaCost: number;
  /** Texte de règle déjà rédigé pour la couche de présentation. */
  readonly rulesText?: string;
  /**
   * Carte « Birth pattern » : son motif et son texte de règle suivent la forme
   * de naissance de sa famille pour la partie en cours.
   */
  readonly followsBirthShape?: boolean;
  readonly flavorText?: string;
  /** Repères purement visuels affichés sur les cases vides du motif. */
  readonly patternAnnotations?: ReadonlyArray<CardPatternAnnotation>;
  readonly behaviors?: ReadonlyArray<CardBehaviorDefinition>;
}

export type CardBehaviorDefinition = CellBehaviorDefinition;
export type RelativeCardEffectTarget = RelativeEffectTarget;
export type CardMapEffectDefinition = CellMapEffectDefinition;
