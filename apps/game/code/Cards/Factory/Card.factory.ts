import type { CardDefinition } from "../../../../shared/cards/Card.type";
import { createPattern } from "../../../../shared/cards/CardPattern.catalog";
import { createTileBehaviors } from "../../Plants/Components/Behaviors/TileBehaviorFactory.component";
import { essenceCatalog } from "../../Plants/Components/Essences/EssenceCatalog.component";
import { Card } from "../Model/Card";
import type { EssenceDefinition, EssenceFamilyId } from "../Types/CardUi.type";

/** Résout une définition déclarative en carte prête à être utilisée. */
export class CardFactory {
  private readonly familiesById: ReadonlyMap<
    EssenceFamilyId,
    EssenceDefinition
  >;

  constructor(families: ReadonlyArray<EssenceDefinition>) {
    const familiesById = new Map<EssenceFamilyId, EssenceDefinition>();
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
        ? essenceCatalog.get(definition.essenceId)
        : family.essence,
      behaviors: createTileBehaviors(definition.behaviors ?? []),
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
