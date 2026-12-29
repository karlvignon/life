import { ATTRIBUTES } from "../attributes";
import { CARD_DEFINITIONS } from "./Card.catalog";
import { rulesTextOf } from "./CardPatterns";
import {
  CARD_POWERS,
  cardPowerRulesTexts,
  cardPowersOf,
  CELL_ORIGIN_RULES_TEXT,
  DUPLICATION_POWER,
  EXPLOSIVE_POWER,
  GUARDIAN_POWER,
  HEAL_POWER,
  HEAL_RANGE,
  inheritanceRulesText,
  POISON_POWER,
  SILENCER_POWER,
  SPORE_POWER,
  THORNBURST_POWER,
  VITALITY_POWER,
  type CardPowerDefinition,
} from "./CardPower";
import {
  sporeDropOffsetsOf,
  SPORE_DROP_RANGE,
  SPORE_GERMINATING_ORIGINS,
  sporeGerminationNeighborsOf,
} from "../spores";
import { CELL_ORIGINS } from "../cellOrigins";
import { declaredSeedRange, STARTING_SEED_RANGE_VALUE } from "./SeedRange";
import { BIRTH_SHAPE_IDS, birthShapeForm } from "../birthShapes";
import { GRID_KINDS } from "../map/mapGrid";
import { createMatchContent } from "../matchContent";
import { BIRTH_RULES_TOKEN } from "./BirthCard";
import { FLORA_CELL_CARD } from "./Flora/cell.card";
import { MUSHROOM_CELL_CARD } from "./Mushroom/cell.card";
import { describe, expect, it } from "vitest";

/**
 * Un texte de règle annonce ce que la carte fait vraiment : chaque nombre
 * qu'il cite est relu ici dans l'effet lui-même.
 */
function lifecycleBehavior(power: CardPowerDefinition) {
  if (power.behavior.kind !== "lifecycle.effects") {
    throw new Error(`${power.id} is not a lifecycle power`);
  }
  return power.behavior;
}

function amounts(effects: ReadonlyArray<object> | undefined): number[] {
  return (effects ?? []).flatMap((effect) =>
    "amount" in effect ? [effect.amount as number] : [],
  );
}

describe("card rules text", () => {
  it("states the damage and reach of the poison", () => {
    const effects = lifecycleBehavior(POISON_POWER).onCycle?.effects ?? [];
    const [damage, ...others] = amounts(effects);

    expect(others.every((amount) => amount === damage)).toBe(true);
    expect(POISON_POWER.rulesText).toContain(`inflige ${damage} dégâts`);
    expect(POISON_POWER.rulesText).toContain(
      `aux ${effects.length} cellules voisines`,
    );
  });

  it("states the damage and reach of the explosion", () => {
    const effects = lifecycleBehavior(EXPLOSIVE_POWER).onDeath ?? [];
    const [damage] = amounts(effects);

    expect(EXPLOSIVE_POWER.rulesText).toContain(`inflige ${damage} dégâts`);
    expect(EXPLOSIVE_POWER.rulesText).toContain(
      `aux ${effects.length} cellules voisines`,
    );
  });

  it("states the damage and reach of the thorns", () => {
    const effects = lifecycleBehavior(THORNBURST_POWER).onAppear ?? [];
    const [damage, ...others] = amounts(effects);

    expect(effects).not.toEqual([]);
    expect(others.every((amount) => amount === damage)).toBe(true);
    expect(THORNBURST_POWER.rulesText).toContain(`inflige ${damage} dégâts`);
    expect(THORNBURST_POWER.rulesText).toContain(
      `aux ${effects.length} cellules voisines`,
    );
  });

  it.each(GRID_KINDS)(
    "says on a %s grid which powers a cell loses once they triggered",
    (gridKind) => {
      const lost = cardPowersOf(gridKind).filter(
        ({ behavior }) => behavior.removeOnCast,
      );
      expect(lost.map(({ id }) => id)).toEqual([THORNBURST_POWER.id]);
      for (const { rulesText } of cardPowersOf(gridKind)) {
        expect(rulesText.includes("perd ce pouvoir")).toBe(
          lost.some((power) => power.rulesText === rulesText),
        );
      }
    },
  );

  it("states how many cells a duplication spawns, and for how long", () => {
    const behavior = lifecycleBehavior(DUPLICATION_POWER);

    expect(DUPLICATION_POWER.rulesText).toContain(
      `jusqu’à ${behavior.onDeath?.length} DuplicationFlora`,
    );
    expect(DUPLICATION_POWER.rulesText).toContain(
      `sur ${behavior.inheritableScore} générations`,
    );
  });

  it("states the period, amount and range of the heal", () => {
    const { onCycle } = lifecycleBehavior(HEAL_POWER);
    const [heal, ...others] = amounts(onCycle?.effects);

    expect(others.every((amount) => amount === heal)).toBe(true);
    expect(HEAL_POWER.rulesText).toContain(`Tous les ${onCycle?.every} cycles`);
    expect(HEAL_POWER.rulesText).toContain(`soigne de ${heal} `);
    expect(HEAL_POWER.rulesText).toContain(`à ${HEAL_RANGE} cases ou moins`);
  });

  it("states the bonus and reach of the vitality", () => {
    const effects = lifecycleBehavior(VITALITY_POWER).onBirth ?? [];
    const [bonus] = effects.flatMap((effect) =>
      "value" in effect ? [effect.value as number] : [],
    );

    expect(VITALITY_POWER.rulesText).toContain(`+${bonus} reproductibilité`);
    expect(VITALITY_POWER.rulesText).toContain(
      `aux ${effects.length} cellules voisines`,
    );
  });

  it("states over how many generations a power is passed on, when it says so", () => {
    const telling = CARD_POWERS.filter(({ effectText }) => effectText);
    expect(telling).toContain(VITALITY_POWER);
    for (const { behavior, effectText, rulesText } of telling) {
      expect(rulesText).toBe(
        `${effectText} ${inheritanceRulesText(behavior.inheritableScore)}`,
      );
    }
    expect(inheritanceRulesText(-1)).toContain("sans limite");
    expect(inheritanceRulesText(0)).toContain("non transmissible");
    expect(inheritanceRulesText(1)).toContain("sur 1 génération.");
    expect(inheritanceRulesText(2)).toContain("sur 2 générations.");
  });

  it("states the generations a card sets for its powers", () => {
    expect(cardPowerRulesTexts(VITALITY_POWER.id, 3).hex).toMatch(
      /^Cri de guerre.*Transmissible sur 3 générations\.$/,
    );
    // Un pouvoir qui n'en disait rien le dit, une fois.
    expect(cardPowerRulesTexts(POISON_POWER.id, 0).square).toBe(
      `${POISON_POWER.rulesText} ${inheritanceRulesText(0)}`,
    );
    for (const { id, powerGenerations, rulesText } of CARD_DEFINITIONS) {
      if (powerGenerations === undefined) continue;
      expect(rulesTextOf(rulesText, "square"), id).toContain(
        inheritanceRulesText(powerGenerations),
      );
    }
  });

  it("states the share and reach of the guard", () => {
    const effects = lifecycleBehavior(GUARDIAN_POWER).onBirth ?? [];
    const shares = effects.flatMap((effect) =>
      "value" in effect ? [effect.value as number] : [],
    );

    expect(shares).toHaveLength(effects.length);
    expect(shares.every((share) => share === shares[0])).toBe(true);
    expect(GUARDIAN_POWER.rulesText).toContain(
      `${shares[0]! * 100} % des dégâts`,
    );
    // La part annoncée est celle qui joue : elle tient sous le plafond.
    expect(shares[0]).toBeLessThanOrEqual(ATTRIBUTES.guard.maximum);
    expect(GUARDIAN_POWER.rulesText).toContain(
      `des ${effects.length} cases voisines`,
    );
  });

  it("states the reach of the silence, and silences where it says", () => {
    const behavior = lifecycleBehavior(SILENCER_POWER);
    const effects = behavior.onBirth ?? [];

    expect(effects.length).toBeGreaterThan(0);
    for (const effect of effects) {
      if (effect.type !== "modifier:add") throw new Error(effect.type);
      // Un silence qui tient tant que le Silencer vit, et qui se compte.
      expect(effect.attribute).toBe("silence");
      expect(effect.operation).toBe("add");
      expect(effect.value).toBeGreaterThan(ATTRIBUTES.silence.minimum);
      expect(effect.lifetime).toEqual({ type: "while-source-alive" });
    }
    expect(SILENCER_POWER.rulesText).toContain("tant qu’il vit");
    expect(SILENCER_POWER.rulesText).toContain(
      `des ${effects.length} cases voisines`,
    );
    // Le silence est tout ce que le pouvoir fait, et à la naissance seule.
    expect(behavior.onCycle).toBeUndefined();
    expect(behavior.onDeath).toBeUndefined();
    expect(SILENCER_POWER.familyIds).toEqual(["mushroom"]);
  });

  it("states the reach of the spores, and drops them where it says", () => {
    const effects = lifecycleBehavior(SPORE_POWER).onDeath ?? [];

    expect(effects.map(({ type }) => type)).toEqual(
      sporeDropOffsetsOf("square").map(() => "drop-spore"),
    );
    expect(effects.map(({ target }) => target)).toEqual(
      sporeDropOffsetsOf("square"),
    );
    // Une croix : quatre bras, chacun de la portée annoncée.
    expect(sporeDropOffsetsOf("square")).toHaveLength(4 * SPORE_DROP_RANGE);
    expect(
      Math.max(
        ...sporeDropOffsetsOf("square").map(
          ({ x, y }) => Math.abs(x) + Math.abs(y),
        ),
      ),
    ).toBe(SPORE_DROP_RANGE);
    expect(SPORE_POWER.rulesText).toContain(
      `jusqu’à ${SPORE_DROP_RANGE} cases`,
    );
  });

  it("names the plants that make a spore grow, the way the rule picks them", () => {
    const text = SPORE_POWER.rulesText;

    for (const origin of CELL_ORIGINS) {
      const named = CELL_ORIGIN_RULES_TEXT[origin];
      expect(text.includes(named), `${origin} in "${text}"`).toBe(
        SPORE_GERMINATING_ORIGINS.includes(origin),
      );
    }
  });

  it("says a diagonal does not count when the rule leaves diagonals out", () => {
    const diagonal = sporeGerminationNeighborsOf("square").some(
      ({ x, y }) => x !== 0 && y !== 0,
    );

    expect(SPORE_POWER.rulesText.includes("pas en diagonale")).toBe(!diagonal);
  });

  it("states how a family is born in this game, on this grid", () => {
    for (const gridKind of GRID_KINDS) {
      for (const shape of BIRTH_SHAPE_IDS) {
        const { cards } = createMatchContent(
          { birthShapes: { mushroom: shape, flora: shape } },
          [],
          gridKind,
        );
        // « les 4 parents… », en tête de phrase : la majuscule mise à part.
        const parents = birthShapeForm(shape, gridKind).parentsText.slice(1);
        for (const { id } of [MUSHROOM_CELL_CARD, FLORA_CELL_CARD]) {
          expect(cards.getCard(id)!.rulesText).toContain(parents);
        }
        for (const card of cards.cards) {
          expect(card.rulesText, card.id).not.toContain(BIRTH_RULES_TOKEN);
        }
      }
    }
  });

  it("covers every power of the game", () => {
    expect(CARD_POWERS.map(({ id }) => id).sort()).toEqual(
      [
        DUPLICATION_POWER,
        EXPLOSIVE_POWER,
        GUARDIAN_POWER,
        HEAL_POWER,
        POISON_POWER,
        SILENCER_POWER,
        SPORE_POWER,
        THORNBURST_POWER,
        VITALITY_POWER,
      ]
        .map(({ id }) => id)
        .sort(),
    );
  });

  it("states the seed range a starting card really opens", () => {
    const starters = CARD_DEFINITIONS.filter(({ rulesText }) =>
      rulesTextOf(rulesText, "square")?.includes("portée de semis de"),
    );

    expect(starters.length).toBeGreaterThan(0);
    for (const card of starters) {
      const range = declaredSeedRange(card.behaviors);
      expect(range).toBe(STARTING_SEED_RANGE_VALUE);
      expect(card.rulesText).toContain(`portée de semis de ${range} cases`);
    }
  });
});
