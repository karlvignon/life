import type { BehaviorDisplay } from "../behaviorDisplay";
import type { CellOrigin } from "../cellOrigins";
import type { CellOffset, GridKind, GridShape } from "../map/grid";
import { byGridKind, DEFAULT_GRID_KIND, GRID_KINDS } from "../map/mapGrid";
import {
  SPORE_DROP_RANGE,
  SPORE_GERMINATING_ORIGINS,
  SPORE_POWER_INHERITANCE,
  SPORE_TRAIL_RANGE,
  sporeDropOffsetsOf,
  sporeTrailOffsetsOf,
} from "../spores";
import {
  BehaviorInheritanceScore,
  type CardBehaviorDefinition,
  type EssenceFamilyId,
  type CardEffectTarget,
} from "./Card.type";

export type CardPowerId = string;

/**
 * Comportement que porte la cellule dotée du pouvoir. Il se montre toujours :
 * le joueur doit pouvoir lire les pouvoirs d'une plante sur la carte.
 */
export type CardPowerBehavior = CardBehaviorDefinition & {
  readonly display: BehaviorDisplay;
};

/**
 * Pouvoir qu'une cellule peut porter. Les cartes intégrées et le créateur de
 * carte puisent dans la même liste.
 *
 * Un pouvoir vise des cases autour de sa cellule : ses cases, et le texte qui
 * les compte, dépendent de la forme des cases de la partie. Son identifiant,
 * son nom, son repère, ses familles et l'identifiant de son comportement sont
 * les mêmes sur toute grille.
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
/**
 * Ce que chaque Silencer ajoute au `silence` d'une case voisine. Toute valeur
 * positive réduit au silence : seul compte qu'il en reste tant qu'un
 * Silencer vit.
 */
const SILENCE_VALUE = 1;

/** Icône et couleur de chaque pouvoir, distinctes d'un pouvoir à l'autre. */
const POWER_DISPLAYS = Object.freeze({
  poison: Object.freeze({ icon: "skull", color: 0x84cc16 }),
  explosive: Object.freeze({ icon: "blast", color: 0xf97316 }),
  duplication: Object.freeze({ icon: "twins", color: 0x38bdf8 }),
  heal: Object.freeze({ icon: "heal", color: 0x34d399 }),
  vitality: Object.freeze({ icon: "vigor", color: 0xeab308 }),
  guardian: Object.freeze({ icon: "shield", color: 0x60a5fa }),
  silencer: Object.freeze({ icon: "mute", color: 0xa78bfa }),
  spore: Object.freeze({ icon: "spore", color: 0xd6a35c }),
  sporeTrail: Object.freeze({ icon: "trail", color: 0xf472b6 }),
} as const satisfies Record<keyof CardPowerSet, BehaviorDisplay>);

/** Comment le texte d'une règle nomme les cases à côté d'une cellule. */
const ADJACENT_WORDS: Readonly<Record<GridKind, string>> = {
  square: "en croix",
  hex: "en étoile",
};

/** Comment le texte d'une règle nomme la case devant une cellule (`forward`). */
const FORWARD_WORDS: Readonly<Record<GridKind, string>> = {
  square: "N",
  hex: "NE",
};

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
function sporeGerminationRulesText(shape: GridShape): string {
  const origins = SPORE_GERMINATING_ORIGINS.map(
    (origin) => CELL_ORIGIN_RULES_TEXT[origin],
  ).join(" ou ");
  // Ne le précise que là où une diagonale est une voisine sans être à côté.
  const diagonal =
    shape.adjacentOffsets.length < shape.neighborOffsets.length
      ? ", pas en diagonale,"
      : "";
  return `Une plante alliée ${origins} qui devient adulte à côté d’un spore${diagonal} y fait pousser sa pareille.`;
}

/**
 * Râle d'agonie qui dépose un spore sur chacune de ces cases, relatives à la
 * plante et tournées avec elle. Deux formes de dépôt sont deux comportements :
 * à chacune son identifiant.
 */
export function sporeBehavior(
  id: string,
  offsets: ReadonlyArray<Readonly<CellOffset>>,
  display: BehaviorDisplay,
): CardPowerBehavior {
  return Object.freeze({
    kind: "lifecycle.effects" as const,
    id,
    inheritableScore: SPORE_POWER_INHERITANCE,
    display,
    onDeath: Object.freeze(
      offsets.map((target) =>
        Object.freeze({ type: "drop-spore" as const, target }),
      ),
    ),
  });
}

/** Les pouvoirs du jeu, écrits pour une forme de cases. */
interface CardPowerSet {
  readonly poison: CardPowerDefinition;
  readonly explosive: CardPowerDefinition;
  readonly duplication: CardPowerDefinition;
  readonly heal: CardPowerDefinition;
  readonly vitality: CardPowerDefinition;
  readonly guardian: CardPowerDefinition;
  readonly silencer: CardPowerDefinition;
  readonly spore: CardPowerDefinition;
  readonly sporeTrail: CardPowerDefinition;
}

function buildCardPowers(shape: GridShape): CardPowerSet {
  const neighbors: ReadonlyArray<CardEffectTarget> = shape.neighborOffsets;
  const adjacent: ReadonlyArray<CardEffectTarget> = shape.adjacentOffsets;
  const adjacentWords = ADJACENT_WORDS[shape.kind];
  const germination = sporeGerminationRulesText(shape);
  // La cellule soignée est devant le porteur ; les deux autres champignons
  // sont de part et d'autre d'elle, à un cran de rotation de « devant ».
  const turn = shape.rotations[1] ?? 0;
  const beside = (degrees: number): CardEffectTarget => {
    const side = shape.rotateOffset(shape.forward, degrees);
    return Object.freeze({
      x: shape.forward.x + side.x,
      y: shape.forward.y + side.y,
    });
  };
  const healRequiredNeighbors: ReadonlyArray<CardEffectTarget> = Object.freeze([
    beside(-turn),
    beside(turn),
  ]);

  return Object.freeze({
    poison: Object.freeze({
      id: "poison",
      label: "Poison",
      glyph: "P",
      rulesText: `À chaque cycle, inflige ${POISON_DAMAGE} dégâts aux ${neighbors.length} cellules voisines — même aux alliées.`,
      familyIds: Object.freeze(["flora"]),
      behavior: Object.freeze({
        kind: "lifecycle.effects" as const,
        id: "poison-flora-cycle",
        inheritableScore: BehaviorInheritanceScore.INFINITE,
        display: POWER_DISPLAYS.poison,
        onCycle: Object.freeze({
          every: 1,
          effects: Object.freeze(
            neighbors.map((target) =>
              Object.freeze({
                type: "damage" as const,
                target,
                amount: POISON_DAMAGE,
              }),
            ),
          ),
        }),
      }),
    }),

    explosive: Object.freeze({
      id: "explosive",
      label: "Explosive",
      glyph: "E",
      rulesText: `Râle d’agonie — inflige ${EXPLOSIVE_DAMAGE} dégâts aux ${neighbors.length} cellules voisines, alliées comme ennemies.`,
      familyIds: Object.freeze(["flora"]),
      behavior: Object.freeze({
        kind: "lifecycle.effects" as const,
        id: "explosive-flora-death",
        inheritableScore: BehaviorInheritanceScore.INFINITE,
        display: POWER_DISPLAYS.explosive,
        onDeath: Object.freeze(
          neighbors.map((target) =>
            Object.freeze({
              type: "damage" as const,
              target,
              amount: EXPLOSIVE_DAMAGE,
            }),
          ),
        ),
      }),
    }),

    duplication: Object.freeze({
      id: "duplication",
      label: "Duplication",
      glyph: "D",
      rulesText: `Râle d’agonie — fait naître jusqu’à ${adjacent.length} DuplicationFlora ${adjacentWords}. Transmissible sur ${DUPLICATION_GENERATIONS} générations.`,
      familyIds: Object.freeze(["flora"]),
      behavior: Object.freeze({
        kind: "lifecycle.effects" as const,
        id: "duplication-flora-death",
        inheritableScore: DUPLICATION_GENERATIONS,
        display: POWER_DISPLAYS.duplication,
        onDeath: Object.freeze(
          adjacent.map((target) =>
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
    }),

    heal: Object.freeze({
      id: "heal",
      label: "Heal",
      glyph: "H",
      rulesText: `Formation — tous les ${HEAL_PERIOD_IN_CYCLES} cycles, soigne de ${HEAL_AMOUNT} la cellule ${FORWARD_WORDS[shape.kind]} encadrée par les ${healRequiredNeighbors.length + 1} champignons.`,
      familyIds: Object.freeze(["mushroom"]),
      behavior: Object.freeze({
        kind: "lifecycle.formation-heal" as const,
        id: "heal-mushroom-formation",
        inheritableScore: BehaviorInheritanceScore.NONE,
        display: POWER_DISPLAYS.heal,
        every: HEAL_PERIOD_IN_CYCLES,
        amount: HEAL_AMOUNT,
        target: Object.freeze({ x: shape.forward.x, y: shape.forward.y }),
        requiredNeighbors: healRequiredNeighbors,
        requiredEssenceId: "mushroom",
      }),
    }),

    vitality: Object.freeze({
      id: "vitality",
      label: "Vitality",
      glyph: "V",
      rulesText: `Cri de guerre — donne +${VITALITY_REPRODUCTION_BONUS} reproductibilité aux ${neighbors.length} cellules voisines. Effet transmissible sans limite.`,
      familyIds: Object.freeze(["mushroom"]),
      behavior: Object.freeze({
        kind: "lifecycle.effects" as const,
        id: "vitality-mushroom-birth",
        inheritableScore: BehaviorInheritanceScore.INFINITE,
        display: POWER_DISPLAYS.vitality,
        onBirth: Object.freeze(
          neighbors.map((target) =>
            Object.freeze({
              type: "attribute:add" as const,
              target,
              attribute: "reproductionPoints" as const,
              value: VITALITY_REPRODUCTION_BONUS,
            }),
          ),
        ),
      }),
    }),

    guardian: Object.freeze({
      id: "guardian",
      label: "Guardian",
      glyph: "G",
      rulesText: `Garde — prend sur lui ${GUARDIAN_SHARE * 100} % des dégâts que les cellules infligent à ses alliées des ${neighbors.length} cases voisines.`,
      familyIds: Object.freeze(["tree"]),
      behavior: Object.freeze({
        kind: "lifecycle.effects" as const,
        id: "guardian-tree-birth",
        inheritableScore: BehaviorInheritanceScore.NONE,
        display: POWER_DISPLAYS.guardian,
        onBirth: Object.freeze(
          neighbors.map((target) =>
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
    }),

    // Le silence est un attribut des cases voisines : la cellule qui s'y
    // trouve, alliée ou non, n'a plus de pouvoir tant que le champignon vit.
    silencer: Object.freeze({
      id: "silencer",
      label: "Silencer",
      glyph: "M",
      rulesText: `Silence — tant qu’il vit, les cellules des ${neighbors.length} cases voisines, alliées comme ennemies, n’ont plus de pouvoir : ni cri de guerre, ni effet de cycle, ni râle d’agonie.`,
      familyIds: Object.freeze(["mushroom"]),
      behavior: Object.freeze({
        kind: "lifecycle.effects" as const,
        id: "silencer-mushroom-birth",
        inheritableScore: BehaviorInheritanceScore.NONE,
        display: POWER_DISPLAYS.silencer,
        onBirth: Object.freeze(
          neighbors.map((target) =>
            Object.freeze({
              type: "modifier:add" as const,
              target,
              key: "silencer",
              attribute: "silence" as const,
              operation: "add" as const,
              value: SILENCE_VALUE,
              lifetime: Object.freeze({ type: "while-source-alive" as const }),
            }),
          ),
        ),
      }),
    }),

    spore: Object.freeze({
      id: "spore",
      label: "Spore",
      glyph: "S",
      rulesText: `Râle d’agonie — dépose un spore sur chaque case libre ${adjacentWords}, jusqu’à ${SPORE_DROP_RANGE} cases. ${germination}`,
      familyIds: Object.freeze(["flora", "tree"]),
      behavior: sporeBehavior(
        "spore-death",
        sporeDropOffsetsOf(shape.kind),
        POWER_DISPLAYS.spore,
      ),
    }),

    // Traînée de spores : en ligne devant la plante, dans le sens de sa pose.
    sporeTrail: Object.freeze({
      id: "spore-trail",
      label: "SporeTrail",
      glyph: "T",
      rulesText: `Râle d’agonie — dépose un spore sur chaque case libre devant elle, jusqu’à ${SPORE_TRAIL_RANGE} cases. ${germination}`,
      familyIds: Object.freeze(["flora"]),
      behavior: sporeBehavior(
        "spore-trail-death",
        sporeTrailOffsetsOf(shape.kind),
        POWER_DISPLAYS.sporeTrail,
      ),
    }),
  });
}

const cardPowerSetOf = byGridKind(buildCardPowers);

/**
 * Tous les pouvoirs du jeu sur ce type de grille, dans l'ordre où le
 * créateur de carte les propose.
 */
export const cardPowersOf = byGridKind(
  (shape): ReadonlyArray<CardPowerDefinition> =>
    Object.freeze(Object.values(cardPowerSetOf(shape.kind))),
);

// Les pouvoirs sur une grille carrée, celle par défaut : ce que nomment les
// cartes intégrées. Une partie sur une autre grille lit les siens dans son
// catalogue, sous les mêmes identifiants (`createMatchContent`).
const SQUARE_POWERS = cardPowerSetOf(DEFAULT_GRID_KIND);
export const POISON_POWER = SQUARE_POWERS.poison;
export const EXPLOSIVE_POWER = SQUARE_POWERS.explosive;
export const DUPLICATION_POWER = SQUARE_POWERS.duplication;
export const HEAL_POWER = SQUARE_POWERS.heal;
export const VITALITY_POWER = SQUARE_POWERS.vitality;
export const GUARDIAN_POWER = SQUARE_POWERS.guardian;
export const SILENCER_POWER = SQUARE_POWERS.silencer;
export const SPORE_POWER = SQUARE_POWERS.spore;
export const SPORE_TRAIL_POWER = SQUARE_POWERS.sporeTrail;
export const CARD_POWERS: ReadonlyArray<CardPowerDefinition> =
  cardPowersOf(DEFAULT_GRID_KIND);

/**
 * Le pouvoir de cet identifiant. Sans type de grille : celui de la grille
 * carrée, pour ce qui ne dépend pas de la forme des cases (nom, repère,
 * familles, identifiant du comportement).
 */
export function getCardPower(
  powerId: CardPowerId,
  gridKind: GridKind = DEFAULT_GRID_KIND,
): CardPowerDefinition | undefined {
  return cardPowersOf(gridKind).find(({ id }) => id === powerId);
}

/** Pouvoirs qu'une cellule de cette famille peut recevoir à la création. */
export function cardPowersOfFamily(
  familyId: EssenceFamilyId,
  gridKind: GridKind = DEFAULT_GRID_KIND,
): ReadonlyArray<CardPowerDefinition> {
  return cardPowersOf(gridKind).filter(({ familyIds }) =>
    familyIds.includes(familyId),
  );
}

/**
 * Texte de règle d'un pouvoir sur chaque type de grille : ce qu'une carte
 * intégrée affiche quand son texte est celui de son pouvoir.
 */
export function cardPowerRulesTexts(
  powerId: CardPowerId,
): Readonly<Record<GridKind, string>> {
  return Object.freeze(
    Object.fromEntries(
      GRID_KINDS.map((kind) => [kind, getCardPower(powerId, kind)!.rulesText]),
    ) as Record<GridKind, string>,
  );
}
