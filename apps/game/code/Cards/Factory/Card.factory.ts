import { birthCardRulesText } from "@/shared/cards/BirthCard";
import type { CardDefinition } from "@/shared/cards/Card.type";
import { countCardPowers } from "@/shared/cards/CardCost";
import {
  defaultBirthShapeOf,
  type BirthShapeId,
} from "@/shared/contracts/BirthShape";
import { toBehaviorInstance, type EssenceCatalog } from "../../Plants/main";
import { Card } from "../Model/Card";
import type { EssenceFamily, EssenceFamilyId } from "../Types/CardUi.type";
import { BirthShapePattern } from "./PatternFactory/BirthShapePattern.component";
import { GridPattern } from "./PatternFactory/GridPattern.component";

/** Forme de naissance courante d'une famille, ou undefined sans forme. */
export type BirthShapeResolver = (
  familyId: EssenceFamilyId,
) => BirthShapeId | undefined;

/** Résout une définition déclarative en carte prête à être utilisée. */
export class CardFactory {
  private readonly familiesById: ReadonlyMap<EssenceFamilyId, EssenceFamily>;
  /** Essence type de chaque famille : aucune carte ne la paie. */
  private readonly familyEssenceIds: ReadonlySet<string>;

  constructor(
    families: ReadonlyArray<EssenceFamily>,
    private readonly essences: EssenceCatalog,
    private readonly birthShapeOf: BirthShapeResolver = defaultBirthShapeOf,
  ) {
    const familiesById = new Map<EssenceFamilyId, EssenceFamily>();
    for (const family of families) {
      if (familiesById.has(family.id)) {
        throw new RangeError(`Duplicate essence family: ${family.id}`);
      }
      familiesById.set(family.id, family);
    }
    this.familiesById = familiesById;
    this.familyEssenceIds = new Set(families.map(({ essence }) => essence.id));
  }

  create(definition: CardDefinition): Card {
    const family = this.familiesById.get(definition.familyId);
    if (!family) {
      throw new Error(`Unknown essence family: ${definition.familyId}`);
    }

    const currentBirthShape = definition.followsBirthShape
      ? this.birthShapeResolverFor(definition)
      : null;

    return new Card({
      id: definition.id,
      familyId: definition.familyId,
      label: definition.label,
      rulesText: currentBirthShape
        ? () => birthCardRulesText(currentBirthShape(), family.label)
        : (definition.rulesText ?? createDefaultRulesText(definition)),
      flavorText: definition.flavorText,
      patternAnnotations: definition.patternAnnotations,
      pattern: currentBirthShape
        ? new BirthShapePattern(currentBirthShape, family.essence)
        : this.createGridPattern(definition, family),
      familyEssence: family.essence,
      freeEssenceIds: this.familyEssenceIds,
      behaviors: (definition.behaviors ?? []).map(toBehaviorInstance),
      powerCount: countCardPowers(
        definition.behaviors,
        definition.pattern?.cells,
      ),
      consumable: definition.consumable,
      inStartingHand: definition.inStartingHand,
    });
  }

  /**
   * Une case sans essence porte celle de la famille de la carte ; les autres
   * nomment la leur, y compris celle d'une autre famille.
   */
  private createGridPattern(
    definition: CardDefinition,
    family: EssenceFamily,
  ): GridPattern {
    if (!definition.pattern) {
      throw new RangeError(`Card ${definition.id} has no pattern`);
    }
    return new GridPattern(definition.pattern, (essenceId) =>
      essenceId === undefined ? family.essence : this.essences.get(essenceId),
    );
  }

  private birthShapeResolverFor(
    definition: CardDefinition,
  ): () => BirthShapeId {
    const { familyId } = definition;
    const resolve = (): BirthShapeId => {
      const shapeId = this.birthShapeOf(familyId);
      if (!shapeId) {
        throw new Error(`Family ${familyId} has no birth shape`);
      }
      return shapeId;
    };
    // Échoue dès la construction du catalogue pour une famille sans forme.
    resolve();
    return resolve;
  }
}

function createDefaultRulesText(definition: CardDefinition): string {
  const seedRange = definition.behaviors?.find(
    (behavior) => behavior.type === "seed-range",
  );
  const canBlindSeed = definition.behaviors?.some(
    (behavior) => behavior.type === "blind-seeding",
  );
  const parts = ["Place ce motif sur la grille."];

  if (seedRange?.type === "seed-range") {
    parts.push(`Portée de semis : ${seedRange.value}.`);
  }
  if (canBlindSeed) {
    parts.push("Peut être posé sans cellule alliée à proximité.");
  }

  return parts.join(" ");
}
