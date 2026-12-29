import type { BehaviorDisplay } from "../behaviorDisplay";
import { INFINITE_INHERITANCE, NO_INHERITANCE } from "../behaviors";
import type { CellOrigin } from "../cellOrigins";
import {
  rangeOffsets,
  type CellOffset,
  type GridKind,
  type GridShape,
} from "../map/grid";
import { byGridKind, DEFAULT_GRID_KIND, GRID_KINDS } from "../map/mapGrid";
import {
  SPORE_DROP_RANGE,
  SPORE_GERMINATING_ORIGINS,
  SPORE_POWER_INHERITANCE,
  sporeDropOffsetsOf,
} from "../spores";
import {
  DUPLICATION_GENERATIONS,
  VITALITY_GENERATIONS,
} from "./PowerInheritance";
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
  /**
   * Le même texte, sans ce qu'il dit de la transmission du pouvoir ; absent
   * quand il n'en dit rien (`cardPowerRulesTexts`).
   */
  readonly effectText?: string;
  /** Familles dont les cellules peuvent recevoir ce pouvoir à la création. */
  readonly familyIds: ReadonlyArray<EssenceFamilyId>;
  readonly behavior: CardPowerBehavior;
}

// Valeurs des pouvoirs : chacune sert à la fois à l'effet et à son texte de
// règle, qui ne peut donc pas annoncer autre chose que ce qui s'applique.
export const POISON_DAMAGE = 1;
export const EXPLOSIVE_DAMAGE = 33;
export const THORNBURST_DAMAGE = 33;
const HEAL_PERIOD_IN_CYCLES = 10;
const HEAL_AMOUNT = 5;
/** Distance jusqu'où un soigneur atteint, en pas d'une case à sa voisine. */
export const HEAL_RANGE = 3;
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
  thornburst: Object.freeze({ icon: "thorns", color: 0xfb7185 }),
  duplication: Object.freeze({ icon: "twins", color: 0x38bdf8 }),
  heal: Object.freeze({ icon: "heal", color: 0x34d399 }),
  vitality: Object.freeze({ icon: "vigor", color: 0xeab308 }),
  guardian: Object.freeze({ icon: "shield", color: 0x60a5fa }),
  silencer: Object.freeze({ icon: "mute", color: 0xa78bfa }),
  spore: Object.freeze({ icon: "spore", color: 0xd6a35c }),
} as const satisfies Record<keyof CardPowerSet, BehaviorDisplay>);

/** Comment un texte de règle dit sur combien de générations un pouvoir passe. */
export function inheritanceRulesText(generations: number): string {
  if (generations === INFINITE_INHERITANCE) {
    return "Effet transmissible sans limite.";
  }
  if (generations === NO_INHERITANCE) return "Effet non transmissible.";
  return `Transmissible sur ${generations} génération${generations > 1 ? "s" : ""}.`;
}

/** Texte d'un pouvoir qui dit aussi comment il se transmet. */
function withInheritance(
  effectText: string,
  generations: number,
): Pick<CardPowerDefinition, "rulesText" | "effectText"> {
  return {
    effectText,
    rulesText: `${effectText} ${inheritanceRulesText(generations)}`,
  };
}

/** Comment le texte d'une règle nomme les cases à côté d'une cellule. */
const ADJACENT_WORDS: Readonly<Record<GridKind, string>> = {
  square: "en croix",
  hex: "en étoile",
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
 * plante. Deux formes de dépôt sont deux comportements : à chacune son
 * identifiant.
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
  readonly thornburst: CardPowerDefinition;
  readonly duplication: CardPowerDefinition;
  readonly heal: CardPowerDefinition;
  readonly vitality: CardPowerDefinition;
  readonly guardian: CardPowerDefinition;
  readonly silencer: CardPowerDefinition;
  readonly spore: CardPowerDefinition;
}

function buildCardPowers(shape: GridShape): CardPowerSet {
  const neighbors: ReadonlyArray<CardEffectTarget> = shape.neighborOffsets;
  const adjacent: ReadonlyArray<CardEffectTarget> = shape.adjacentOffsets;
  const adjacentWords = ADJACENT_WORDS[shape.kind];
  const germination = sporeGerminationRulesText(shape);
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
      // Affiché « Seedburst ». L'identifiant ne change pas : des cartes gardées
      // par des joueurs le citent.
      id: "explosive",
      label: "Seedburst",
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

    // Le pendant de Seedburst : à l'arrivée sur la carte au lieu de la mort.
    thornburst: Object.freeze({
      id: "thornburst",
      label: "Thornburst",
      glyph: "T",
      ...withInheritance(
        `Éclosion — inflige ${THORNBURST_DAMAGE} dégâts aux ${neighbors.length} cellules voisines, puis perd ce pouvoir. Touche alliées comme ennemies.`,
        INFINITE_INHERITANCE,
      ),
      familyIds: Object.freeze(["flora"]),
      behavior: Object.freeze({
        kind: "lifecycle.effects" as const,
        id: "thornburst-flora-appear",
        inheritableScore: BehaviorInheritanceScore.INFINITE,
        removeOnCast: true,
        display: POWER_DISPLAYS.thornburst,
        onAppear: Object.freeze(
          neighbors.map((target) =>
            Object.freeze({
              type: "damage" as const,
              target,
              amount: THORNBURST_DAMAGE,
            }),
          ),
        ),
      }),
    }),

    duplication: Object.freeze({
      id: "duplication",
      label: "Duplication",
      glyph: "D",
      ...withInheritance(
        `Râle d’agonie — fait naître jusqu’à ${adjacent.length} DuplicationFlora ${adjacentWords}.`,
        DUPLICATION_GENERATIONS,
      ),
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
      rulesText: `Tous les ${HEAL_PERIOD_IN_CYCLES} cycles, soigne de ${HEAL_AMOUNT} toutes les cellules à ${HEAL_RANGE} cases ou moins, alliées comme ennemies.`,
      familyIds: Object.freeze(["mushroom"]),
      behavior: Object.freeze({
        kind: "lifecycle.effects" as const,
        id: "heal-mushroom-cycle",
        inheritableScore: BehaviorInheritanceScore.NONE,
        display: POWER_DISPLAYS.heal,
        onCycle: Object.freeze({
          every: HEAL_PERIOD_IN_CYCLES,
          effects: Object.freeze(
            rangeOffsets(shape, HEAL_RANGE).map((target) =>
              Object.freeze({
                type: "heal" as const,
                target,
                amount: HEAL_AMOUNT,
              }),
            ),
          ),
        }),
      }),
    }),

    vitality: Object.freeze({
      id: "vitality",
      label: "Vitality",
      glyph: "V",
      ...withInheritance(
        `Cri de guerre — donne +${VITALITY_REPRODUCTION_BONUS} reproductibilité aux ${neighbors.length} cellules voisines.`,
        VITALITY_GENERATIONS,
      ),
      familyIds: Object.freeze(["mushroom"]),
      behavior: Object.freeze({
        kind: "lifecycle.effects" as const,
        id: "vitality-mushroom-birth",
        inheritableScore: VITALITY_GENERATIONS,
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
      rulesText: `Silence — tant qu’il vit, les cellules des ${neighbors.length} cases voisines, alliées comme ennemies, n’ont plus de pouvoir : ni éclosion, ni cri de guerre, ni effet de cycle, ni râle d’agonie.`,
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
export const THORNBURST_POWER = SQUARE_POWERS.thornburst;
export const DUPLICATION_POWER = SQUARE_POWERS.duplication;
export const HEAL_POWER = SQUARE_POWERS.heal;
export const VITALITY_POWER = SQUARE_POWERS.vitality;
export const GUARDIAN_POWER = SQUARE_POWERS.guardian;
export const SILENCER_POWER = SQUARE_POWERS.silencer;
export const SPORE_POWER = SQUARE_POWERS.spore;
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
 * intégrée affiche quand son texte est celui de son pouvoir. `generations` :
 * ce que la carte déclare en `powerGenerations`, si elle en déclare.
 */
export function cardPowerRulesTexts(
  powerId: CardPowerId,
  generations?: number,
): Readonly<Record<GridKind, string>> {
  return Object.freeze(
    Object.fromEntries(
      GRID_KINDS.map((kind) => {
        const { rulesText, effectText = rulesText } = getCardPower(
          powerId,
          kind,
        )!;
        return [
          kind,
          generations === undefined
            ? rulesText
            : withInheritance(effectText, generations).rulesText,
        ];
      }),
    ) as Record<GridKind, string>,
  );
}
