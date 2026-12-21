import {
  BehaviorInheritanceScore,
  type CardBehaviorDefinition,
  type EssenceFamilyId,
  type RelativeCardEffectTarget,
} from "./Card.type";

export type CardPowerId = string;

/** Comportement d'effet : le seul genre de comportement compté comme pouvoir. */
export type CardPowerBehavior = Extract<
  CardBehaviorDefinition,
  { readonly id: string }
>;

/**
 * Pouvoir qu'une cellule peut porter. Les cartes intégrées et le créateur de
 * carte puisent dans la même liste.
 */
export interface CardPowerDefinition {
  readonly id: CardPowerId;
  readonly label: string;
  /** Repère d'une lettre affiché sur les cases qui portent ce pouvoir. */
  readonly glyph: string;
  readonly rulesText: string;
  /** Familles dont les cellules peuvent recevoir ce pouvoir à la création. */
  readonly familyIds: ReadonlyArray<EssenceFamilyId>;
  readonly behavior: CardPowerBehavior;
}

const MOORE_NEIGHBORS: ReadonlyArray<RelativeCardEffectTarget> = Object.freeze(
  [-1, 0, 1].flatMap((offsetY) =>
    [-1, 0, 1]
      .filter((offsetX) => offsetX !== 0 || offsetY !== 0)
      .map((offsetX) => Object.freeze({ offsetX, offsetY })),
  ),
);

const CROSS_NEIGHBORS: ReadonlyArray<RelativeCardEffectTarget> = Object.freeze([
  Object.freeze({ offsetX: 0, offsetY: -1 }),
  Object.freeze({ offsetX: 1, offsetY: 0 }),
  Object.freeze({ offsetX: 0, offsetY: 1 }),
  Object.freeze({ offsetX: -1, offsetY: 0 }),
]);

export const POISON_POWER: CardPowerDefinition = Object.freeze({
  id: "poison",
  label: "Poison",
  glyph: "P",
  rulesText:
    "À chaque cycle, inflige 10 dégâts aux 8 cellules voisines — même aux alliées.",
  familyIds: Object.freeze(["flora"]),
  behavior: Object.freeze({
    type: "lifecycle-effects" as const,
    id: "poison-flora-cycle",
    inheritableScore: BehaviorInheritanceScore.INFINITE,
    onCycle: Object.freeze({
      effects: Object.freeze(
        MOORE_NEIGHBORS.map((target) =>
          Object.freeze({ type: "damage" as const, target, amount: 10 }),
        ),
      ),
    }),
  }),
});

export const EXPLOSIVE_POWER: CardPowerDefinition = Object.freeze({
  id: "explosive",
  label: "Explosive",
  glyph: "E",
  rulesText:
    "Râle d’agonie — inflige 100 dégâts aux 8 cellules voisines, alliées comme ennemies.",
  familyIds: Object.freeze(["flora"]),
  behavior: Object.freeze({
    type: "lifecycle-effects" as const,
    id: "explosive-flora-death",
    inheritableScore: BehaviorInheritanceScore.INFINITE,
    onDeath: Object.freeze(
      MOORE_NEIGHBORS.map((target) =>
        Object.freeze({ type: "damage" as const, target, amount: 100 }),
      ),
    ),
  }),
});

export const DUPLICATION_POWER: CardPowerDefinition = Object.freeze({
  id: "duplication",
  label: "Duplication",
  glyph: "D",
  rulesText:
    "Râle d’agonie — fait naître jusqu’à 4 DuplicationFlora en croix. Transmissible sur 2 générations.",
  familyIds: Object.freeze(["flora"]),
  behavior: Object.freeze({
    type: "lifecycle-effects" as const,
    id: "duplication-flora-death",
    inheritableScore: 2,
    onDeath: Object.freeze(
      CROSS_NEIGHBORS.map((target) =>
        Object.freeze({
          type: "spawn-essence" as const,
          target,
          essenceId: "flora",
          collision: "if-empty" as const,
          inheritSourceBehaviors: true,
        }),
      ),
    ),
  }),
});

export const HEAL_POWER: CardPowerDefinition = Object.freeze({
  id: "heal",
  label: "Heal",
  glyph: "H",
  rulesText:
    "Formation — tous les 10 cycles, soigne de 5 la cellule N encadrée par les 3 champignons.",
  familyIds: Object.freeze(["mushroom"]),
  behavior: Object.freeze({
    type: "formation-heal" as const,
    id: "heal-mushroom-formation",
    inheritableScore: BehaviorInheritanceScore.NONE,
    every: 10,
    amount: 5,
    target: Object.freeze({ offsetX: 0, offsetY: -1 }),
    requiredNeighbors: Object.freeze([
      Object.freeze({ offsetX: -1, offsetY: -1 }),
      Object.freeze({ offsetX: 1, offsetY: -1 }),
    ]),
    requiredEssenceId: "mushroom",
  }),
});

export const VITALITY_POWER: CardPowerDefinition = Object.freeze({
  id: "vitality",
  label: "Vitality",
  glyph: "V",
  rulesText:
    "Cri de guerre — donne +5 reproductibilité aux 8 cellules voisines. Effet transmissible sans limite.",
  familyIds: Object.freeze(["mushroom"]),
  behavior: Object.freeze({
    type: "lifecycle-effects" as const,
    id: "vitality-mushroom-birth",
    inheritableScore: BehaviorInheritanceScore.INFINITE,
    onBirth: Object.freeze(
      MOORE_NEIGHBORS.map((target) =>
        Object.freeze({
          type: "tile-data:add" as const,
          target,
          property: "reproducibility" as const,
          value: 5,
        }),
      ),
    ),
  }),
});

/** Tous les pouvoirs du jeu, dans l'ordre où le créateur de carte les propose. */
export const CARD_POWERS: ReadonlyArray<CardPowerDefinition> = Object.freeze([
  POISON_POWER,
  EXPLOSIVE_POWER,
  DUPLICATION_POWER,
  HEAL_POWER,
  VITALITY_POWER,
]);

export function getCardPower(
  powerId: CardPowerId,
): CardPowerDefinition | undefined {
  return CARD_POWERS.find(({ id }) => id === powerId);
}

/** Pouvoirs qu'une cellule de cette famille peut recevoir à la création. */
export function cardPowersOfFamily(
  familyId: EssenceFamilyId,
): ReadonlyArray<CardPowerDefinition> {
  return CARD_POWERS.filter(({ familyIds }) => familyIds.includes(familyId));
}
