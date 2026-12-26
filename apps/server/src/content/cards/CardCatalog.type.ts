import type { EssenceFamilyId } from "./Card.type";
import type { EssenceDefinition } from "../essenceDefinitions";

export { BehaviorInheritanceScore } from "./Card.type";

export type { CardId, EssenceFamilyId, EssenceId } from "./Card.type";

/** Famille d'essences proposée dans le sélecteur, avec son essence type. */
export interface EssenceFamily {
  readonly id: EssenceFamilyId;
  readonly label: string;
  readonly essence: Readonly<EssenceDefinition>;
  /** Faux pour une famille jouable qu'un joueur ne peut pas choisir en créant une carte. */
  readonly creatable: boolean;
  /** Essences qu'une carte créée peut assigner à ses cases, en plus. */
  readonly assignableEssences: ReadonlyArray<Readonly<EssenceDefinition>>;
}
