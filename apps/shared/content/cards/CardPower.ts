import type { CellOrigin } from "../cellOrigins";
import type { CellOffset } from "../grid";
import {
  SPORE_DROP_OFFSETS,
  SPORE_DROP_RANGE,
  SPORE_GERMINATING_ORIGINS,
  SPORE_GERMINATION_NEIGHBORS,
  SPORE_POWER_INHERITANCE,
  SPORE_TRAIL_OFFSETS,
  SPORE_TRAIL_RANGE,
} from "../spores";
import {
  BehaviorInheritanceScore,
  type CardBehaviorDefinition,
  type EssenceFamilyId,
  type CardEffectTarget,
} from "./Card.type";

export type CardPowerId = string;

/** Comportement que porte la cellule dotée du pouvoir. */
export type CardPowerBehavior = CardBehaviorDefinition;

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

const MOORE_NEIGHBORS: ReadonlyArray<CardEffectTarget> = Object.freeze(
  [-1, 0, 1].flatMap((y) =>
    [-1, 0, 1]
      .filter((x) => x !== 0 || y !== 0)
      .map((x) => Object.freeze({ x, y })),
  ),
);

const CROSS_NEIGHBORS: ReadonlyArray<CardEffectTarget> = Object.freeze([
  Object.freeze({ x: 0, y: -1 }),
  Object.freeze({ x: 1, y: 0 }),
  Object.freeze({ x: 0, y: 1 }),
  Object.freeze({ x: -1, y: 0 }),
]);

// Valeurs des pouvoirs : chacune sert à la fois à l'effet et à son texte de
// règle, qui ne peut donc pas annoncer autre chose que ce qui s'applique.
export const POISON_DAMAGE = 1;
export const EXPLOSIVE_DAMAGE = 12;
const DUPLICATION_GENERATIONS = 2;
const HEAL_PERIOD_IN_CYCLES = 10;
const HEAL_AMOUNT = 5;
const VITALITY_REPRODUCTION_BONUS = 5;
/** Part d'un coup que le gardien prend à la place de chaque voisine. */
const GUARDIAN_SHARE = 0.5;
/** Champignons qui, avec le porteur, encadrent la cellule soignée. */
const HEAL_REQUIRED_NEIGHBORS: ReadonlyArray<CardEffectTarget> = Object.freeze([
  Object.freeze({ x: -1, y: -1 }),
  Object.freeze({ x: 1, y: -1 }),
]);

export const POISON_POWER: CardPowerDefinition = Object.freeze({
  id: "poison",
  label: "Poison",
  glyph: "P",
  rulesText: `À chaque cycle, inflige ${POISON_DAMAGE} dégâts aux ${MOORE_NEIGHBORS.length} cellules voisines — même aux alliées.`,
  familyIds: Object.freeze(["flora"]),
  behavior: Object.freeze({
    kind: "lifecycle.effects" as const,
    id: "poison-flora-cycle",
    inheritableScore: BehaviorInheritanceScore.INFINITE,
    onCycle: Object.freeze({
      every: 1,
      effects: Object.freeze(
        MOORE_NEIGHBORS.map((target) =>
          Object.freeze({
            type: "damage" as const,
            target,
            amount: POISON_DAMAGE,
          }),
        ),
      ),
    }),
  }),
});

export const EXPLOSIVE_POWER: CardPowerDefinition = Object.freeze({
  id: "explosive",
  label: "Explosive",
  glyph: "E",
  rulesText: `Râle d’agonie — inflige ${EXPLOSIVE_DAMAGE} dégâts aux ${MOORE_NEIGHBORS.length} cellules voisines, alliées comme ennemies.`,
  familyIds: Object.freeze(["flora"]),
  behavior: Object.freeze({
    kind: "lifecycle.effects" as const,
    id: "explosive-flora-death",
    inheritableScore: BehaviorInheritanceScore.INFINITE,
    onDeath: Object.freeze(
      MOORE_NEIGHBORS.map((target) =>
        Object.freeze({
          type: "damage" as const,
          target,
          amount: EXPLOSIVE_DAMAGE,
        }),
      ),
    ),
  }),
});

export const DUPLICATION_POWER: CardPowerDefinition = Object.freeze({
  id: "duplication",
  label: "Duplication",
  glyph: "D",
  rulesText: `Râle d’agonie — fait naître jusqu’à ${CROSS_NEIGHBORS.length} DuplicationFlora en croix. Transmissible sur ${DUPLICATION_GENERATIONS} générations.`,
  familyIds: Object.freeze(["flora"]),
  behavior: Object.freeze({
    kind: "lifecycle.effects" as const,
    id: "duplication-flora-death",
    inheritableScore: DUPLICATION_GENERATIONS,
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
  rulesText: `Formation — tous les ${HEAL_PERIOD_IN_CYCLES} cycles, soigne de ${HEAL_AMOUNT} la cellule N encadrée par les ${HEAL_REQUIRED_NEIGHBORS.length + 1} champignons.`,
  familyIds: Object.freeze(["mushroom"]),
  behavior: Object.freeze({
    kind: "lifecycle.formation-heal" as const,
    id: "heal-mushroom-formation",
    inheritableScore: BehaviorInheritanceScore.NONE,
    every: HEAL_PERIOD_IN_CYCLES,
    amount: HEAL_AMOUNT,
    target: Object.freeze({ x: 0, y: -1 }),
    requiredNeighbors: HEAL_REQUIRED_NEIGHBORS,
    requiredEssenceId: "mushroom",
  }),
});

export const VITALITY_POWER: CardPowerDefinition = Object.freeze({
  id: "vitality",
  label: "Vitality",
  glyph: "V",
  rulesText: `Cri de guerre — donne +${VITALITY_REPRODUCTION_BONUS} reproductibilité aux ${MOORE_NEIGHBORS.length} cellules voisines. Effet transmissible sans limite.`,
  familyIds: Object.freeze(["mushroom"]),
  behavior: Object.freeze({
    kind: "lifecycle.effects" as const,
    id: "vitality-mushroom-birth",
    inheritableScore: BehaviorInheritanceScore.INFINITE,
    onBirth: Object.freeze(
      MOORE_NEIGHBORS.map((target) =>
        Object.freeze({
          type: "attribute:add" as const,
          target,
          attribute: "reproductionPoints" as const,
          value: VITALITY_REPRODUCTION_BONUS,
        }),
      ),
    ),
  }),
});

export const GUARDIAN_POWER: CardPowerDefinition = Object.freeze({
  id: "guardian",
  label: "Guardian",
  glyph: "G",
  rulesText: `Garde — prend sur lui ${GUARDIAN_SHARE * 100} % des dégâts que les cellules infligent à ses alliées des ${MOORE_NEIGHBORS.length} cases voisines.`,
  familyIds: Object.freeze(["tree"]),
  behavior: Object.freeze({
    kind: "lifecycle.effects" as const,
    id: "guardian-tree-birth",
    inheritableScore: BehaviorInheritanceScore.NONE,
    onBirth: Object.freeze(
      MOORE_NEIGHBORS.map((target) =>
        Object.freeze({
          type: "modifier:add" as const,
          target,
          key: "guardian",
          attribute: "guard" as const,
          operation: "add" as const,
          value: GUARDIAN_SHARE,
          lifetime: Object.freeze({ type: "while-source-alive" as const }),
        }),
      ),
    ),
  }),
});

/** Comment un texte de règle dit d'où vient une plante. */
export const CELL_ORIGIN_RULES_TEXT: Readonly<Record<CellOrigin, string>> =
  Object.freeze({
    card: "posée par un joueur",
    evolution: "née de l’évolution",
    effect: "née d’un effet",
    spore: "poussée sur un spore",
    fixture: "posée au lancement",
  });

/**
 * Ce que devient un spore, dit par toute carte qui en dépose : les plantes
 * qu'il cite sont celles que la règle admet.
 */
export const SPORE_GERMINATION_RULES_TEXT = `Une plante alliée ${SPORE_GERMINATING_ORIGINS.map(
  (origin) => CELL_ORIGIN_RULES_TEXT[origin],
).join(" ou ")} qui devient adulte à côté d’un spore${
  SPORE_GERMINATION_NEIGHBORS.some(({ x, y }) => x !== 0 && y !== 0)
    ? ""
    : ", pas en diagonale,"
} y fait pousser sa pareille.`;

/**
 * Râle d'agonie qui dépose un spore sur chacune de ces cases, relatives à la
 * plante et tournées avec elle. Deux formes de dépôt sont deux comportements :
 * à chacune son identifiant.
 */
export function sporeBehavior(
  id: string,
  offsets: ReadonlyArray<Readonly<CellOffset>>,
): CardPowerBehavior {
  return Object.freeze({
    kind: "lifecycle.effects" as const,
    id,
    inheritableScore: SPORE_POWER_INHERITANCE,
    onDeath: Object.freeze(
      offsets.map((target) =>
        Object.freeze({ type: "drop-spore" as const, target }),
      ),
    ),
  });
}

export const SPORE_POWER: CardPowerDefinition = Object.freeze({
  id: "spore",
  label: "Spore",
  glyph: "S",
  rulesText: `Râle d’agonie — dépose un spore sur chaque case libre en croix, jusqu’à ${SPORE_DROP_RANGE} cases. ${SPORE_GERMINATION_RULES_TEXT}`,
  familyIds: Object.freeze(["flora", "tree"]),
  behavior: sporeBehavior("spore-death", SPORE_DROP_OFFSETS),
});

/** Traînée de spores : en ligne devant la plante, dans le sens de sa pose. */
export const SPORE_TRAIL_POWER: CardPowerDefinition = Object.freeze({
  id: "spore-trail",
  label: "SporeTrail",
  glyph: "T",
  rulesText: `Râle d’agonie — dépose un spore sur chaque case libre devant elle, jusqu’à ${SPORE_TRAIL_RANGE} cases. ${SPORE_GERMINATION_RULES_TEXT}`,
  familyIds: Object.freeze(["flora"]),
  behavior: sporeBehavior("spore-trail-death", SPORE_TRAIL_OFFSETS),
});

/** Tous les pouvoirs du jeu, dans l'ordre où le créateur de carte les propose. */
export const CARD_POWERS: ReadonlyArray<CardPowerDefinition> = Object.freeze([
  POISON_POWER,
  EXPLOSIVE_POWER,
  DUPLICATION_POWER,
  HEAL_POWER,
  VITALITY_POWER,
  GUARDIAN_POWER,
  SPORE_POWER,
  SPORE_TRAIL_POWER,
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
