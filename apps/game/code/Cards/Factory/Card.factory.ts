import type { CardDefinition } from "@/shared/cards/Card.type";
import { createPattern } from "@/shared/cards/CardPattern.catalog";
import { toBehaviorInstance, type EssenceCatalog } from "../../Plants/main";
import { Card } from "../Model/Card";
import type { EssenceFamily, EssenceFamilyId } from "../Types/CardUi.type";

/** Résout une définition déclarative en carte prête à être utilisée. */
export class CardFactory {
  private readonly familiesById: ReadonlyMap<EssenceFamilyId, EssenceFamily>;

  constructor(
    families: ReadonlyArray<EssenceFamily>,
    private readonly essences: EssenceCatalog,
  ) {
    const familiesById = new Map<EssenceFamilyId, EssenceFamily>();
    for (const family of families) {
      if (familiesById.has(family.id)) {
        throw new RangeError(`Duplicate essence family: ${family.id}`);
      }
      familiesById.set(family.id, family);
    }
    this.familiesById = familiesById;
  }

  create(definition: CardDefinition): Card {
    const family = this.familiesById.get(definition.familyId);
    if (!family) {
      throw new Error(`Unknown essence family: ${definition.familyId}`);
    }

    return new Card({
      familyId: definition.familyId,
      label: definition.label,
      staminaCost: definition.staminaCost,
      rulesText: definition.rulesText ?? createDefaultRulesText(definition),
      flavorText: definition.flavorText,
      patternAnnotations: definition.patternAnnotations,
      pattern: createPattern(definition.patternId),
      essence: definition.essenceId
        ? this.essences.get(definition.essenceId)
        : family.essence,
      behaviors: (definition.behaviors ?? []).map(toBehaviorInstance),
    });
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
