import { birthCardRulesText, withBirthRules } from "./BirthCard";
import type { CardBehaviorDefinition, CardDefinition } from "./Card.type";
import { countCardPowers } from "./CardCost";
import { cardPowersOf, getCardPower } from "./CardPower";
import { cardPatternOf, rulesTextOf } from "./CardPatterns";
import { declaredSeedRange } from "./SeedRange";
import {
  BLIND_SEEDING_BEHAVIOR_ID,
  validateCellBehaviorDefinition,
} from "../behaviors";
import { defaultBirthShapeOf, type BirthShapeId } from "../birthShapes";
import { toBehaviorInstance } from "../behaviorInstances";
import { FAMILY_BIRTH_BEHAVIOR_ID } from "../catalogs/builtinBehaviors";
import type { EssenceCatalog } from "../catalogs/EssenceCatalog";
import { Card, type CardGraft } from "./Card";
import type { EssenceFamily, EssenceFamilyId } from "./CardCatalog.type";
import { createBirthShapePattern } from "./BirthShapePattern";
import { GridPattern } from "./GridPattern";
import type { GridKind } from "../map/grid";
import { DEFAULT_GRID_KIND } from "../map/mapGrid";

/** Forme de naissance d'une famille pour la partie, ou undefined sans forme. */
export type BirthShapeResolver = (
  familyId: EssenceFamilyId,
) => BirthShapeId | undefined;

/**
 * Résout une définition déclarative en carte prête à être utilisée sur un
 * type de grille : son motif et son texte de règle sont ceux de ce type.
 */
export class CardFactory {
  private readonly familiesById: ReadonlyMap<EssenceFamilyId, EssenceFamily>;
  /** Essence type de chaque famille : aucune carte ne la paie. */
  private readonly familyEssenceIds: ReadonlySet<string>;

  constructor(
    families: ReadonlyArray<EssenceFamily>,
    private readonly essences: EssenceCatalog,
    private readonly birthShapeOf: BirthShapeResolver = defaultBirthShapeOf,
    private readonly gridKind: GridKind = DEFAULT_GRID_KIND,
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

  create(declared: CardDefinition): Card {
    const definition = withPowerGenerations(declared, this.gridKind);
    const family = this.familiesById.get(definition.familyId);
    if (!family) {
      throw new Error(`Unknown essence family: ${definition.familyId}`);
    }

    const birthShape = definition.followsBirthShape
      ? this.birthShapeFor(definition)
      : null;
    const pattern = cardPatternOf(definition, this.gridKind);
    const graft = this.graftOf(definition);
    const gridPattern = birthShape
      ? createBirthShapePattern(birthShape, family.essence, this.gridKind)
      : this.createGridPattern(definition, family);
    const essence = gridPattern.getCells()[0]?.essence ?? family.essence;

    return new Card({
      id: definition.id,
      familyId: definition.familyId,
      label: definition.label,
      rulesText: birthShape
        ? birthCardRulesText(birthShape, family.label, this.gridKind)
        : withBirthRules(
            rulesTextOf(definition.rulesText, this.gridKind) ??
              createDefaultRulesText(definition),
            this.birthShapeOf(definition.familyId),
            this.gridKind,
          ),
      flavorText: definition.flavorText,
      patternAnnotations: birthShape ? undefined : pattern?.annotations,
      pattern: gridPattern,
      gridKind: this.gridKind,
      familyEssence: family.essence,
      freeEssenceIds: this.familyEssenceIds,
      behaviors: (definition.behaviors ?? []).map(toBehaviorInstance),
      powerCount:
        countCardPowers(definition.behaviors, pattern?.cells) + (graft ? 1 : 0),
      consumable: definition.consumable,
      loot: definition.loot,
      inStartingHand: definition.inStartingHand,
      graft,
      capacity: definition.capacity,
      birthShape:
        !graft &&
        essence.evolutionBehaviorIds.includes(FAMILY_BIRTH_BEHAVIOR_ID)
          ? this.birthShapeOf(definition.familyId)
          : undefined,
    });
  }

  private graftOf({
    id,
    graft,
    powerGenerations,
  }: CardDefinition): CardGraft | undefined {
    if (!graft) return undefined;
    const power = getCardPower(graft.powerId, this.gridKind);
    if (!power) {
      throw new Error(`Card ${id} grafts an unknown power: ${graft.powerId}`);
    }
    return Object.freeze({
      power,
      behavior: toBehaviorInstance(
        withGenerations(power.behavior, powerGenerations),
      ),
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
    const pattern = cardPatternOf(definition, this.gridKind);
    if (!pattern) {
      throw new RangeError(
        `Card ${definition.id} has no pattern for a ${this.gridKind} grid`,
      );
    }
    return new GridPattern(pattern, (essenceId) =>
      essenceId === undefined ? family.essence : this.essences.get(essenceId),
    );
  }

  /** Échoue dès la construction du catalogue pour une famille sans forme. */
  private birthShapeFor({ familyId }: CardDefinition): BirthShapeId {
    const shapeId = this.birthShapeOf(familyId);
    if (!shapeId) throw new Error(`Family ${familyId} has no birth shape`);
    return shapeId;
  }
}

/** La carte, ses pouvoirs réglés sur les générations qu'elle déclare. */
function withPowerGenerations(
  definition: CardDefinition,
  gridKind: GridKind,
): CardDefinition {
  const { powerGenerations } = definition;
  if (powerGenerations === undefined) return definition;
  const powerIds = new Set(
    cardPowersOf(gridKind).map(({ behavior }) => behavior.id),
  );
  let powers = definition.graft ? 1 : 0;
  const settle = (behavior: CardBehaviorDefinition): CardBehaviorDefinition => {
    if (!powerIds.has(behavior.id)) return behavior;
    powers += 1;
    return withGenerations(behavior, powerGenerations);
  };
  const behaviors = definition.behaviors?.map(settle);
  const pattern = cardPatternOf(definition, gridKind);
  const settled = {
    ...definition,
    behaviors,
    ...(pattern && {
      patterns: {
        [gridKind]: {
          ...pattern,
          cells: pattern.cells.map((cell) => ({
            ...cell,
            behaviors: cell.behaviors?.map(settle),
          })),
        },
      },
    }),
  } as CardDefinition;
  if (powers === 0) {
    throw new RangeError(
      `Card ${definition.id} sets the generations of a power it does not give`,
    );
  }
  return settled;
}

/** Ce comportement, transmis sur tant de générations ; revalidé avec elles. */
function withGenerations(
  behavior: CardBehaviorDefinition,
  generations: number | undefined,
): CardBehaviorDefinition {
  if (generations === undefined) return behavior;
  const settled = { ...behavior, inheritableScore: generations };
  validateCellBehaviorDefinition(settled);
  return settled;
}

function createDefaultRulesText(definition: CardDefinition): string {
  const seedRange = declaredSeedRange(definition.behaviors);
  const canBlindSeed = definition.behaviors?.some(
    (behavior) => behavior.id === BLIND_SEEDING_BEHAVIOR_ID,
  );
  const parts = ["Place ce motif sur la grille."];

  if (seedRange !== null) parts.push(`Portée de semis : ${seedRange}.`);
  if (canBlindSeed) {
    parts.push("Peut être posé sans cellule alliée à proximité.");
  }

  return parts.join(" ");
}
