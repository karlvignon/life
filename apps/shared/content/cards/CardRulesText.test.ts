import { ATTRIBUTES } from "../attributes";
import { CARD_DEFINITIONS } from "./Card.catalog";
import { rulesTextOf } from "./CardPatterns";
import {
  CARD_POWERS,
  CELL_ORIGIN_RULES_TEXT,
  DUPLICATION_POWER,
  EXPLOSIVE_POWER,
  GUARDIAN_POWER,
  HEAL_POWER,
  POISON_POWER,
  SILENCER_POWER,
  SPORE_POWER,
  SPORE_TRAIL_POWER,
  VITALITY_POWER,
  type CardPowerDefinition,
} from "./CardPower";
import {
  sporeDropOffsetsOf,
  SPORE_DROP_RANGE,
  SPORE_GERMINATING_ORIGINS,
  sporeGerminationNeighborsOf,
  sporeTrailOffsetsOf,
  SPORE_TRAIL_RANGE,
} from "../spores";
import { CELL_ORIGINS } from "../cellOrigins";
import { EFFECT_LIMITS } from "../effects";
import {
  SPORE_TRAIL_BEHAVIOR,
  SPORE_TRAIL_CARD,
} from "./Flora/spore-trail.card";
import { declaredSeedRange, STARTING_SEED_RANGE_VALUE } from "./SeedRange";
import { MUSHROOM_SPROUT_CARD } from "./Mushroom/mushroom-sprout.card";
import { describe, expect, it } from "vitest";
import { BUILTIN_ESSENCE_DEFINITIONS } from "../catalogs/builtinEssences";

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

  it("states how many cells a duplication spawns, and for how long", () => {
    const behavior = lifecycleBehavior(DUPLICATION_POWER);

    expect(DUPLICATION_POWER.rulesText).toContain(
      `jusqu’à ${behavior.onDeath?.length} DuplicationFlora`,
    );
    expect(DUPLICATION_POWER.rulesText).toContain(
      `sur ${behavior.inheritableScore} générations`,
    );
  });

  it("states the period, amount and formation of the heal", () => {
    const behavior = HEAL_POWER.behavior;
    if (behavior.kind !== "lifecycle.formation-heal") {
      throw new Error("not a heal");
    }

    expect(HEAL_POWER.rulesText).toContain(`tous les ${behavior.every} cycles`);
    expect(HEAL_POWER.rulesText).toContain(`soigne de ${behavior.amount}`);
    expect(HEAL_POWER.rulesText).toContain(
      `les ${behavior.requiredNeighbors.length + 1} champignons`,
    );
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

  it("states the length of the spore trail, and drops it in front of the flower", () => {
    if (SPORE_TRAIL_BEHAVIOR.kind !== "lifecycle.effects") {
      throw new Error("the spore trail is not a lifecycle behavior");
    }
    const effects = SPORE_TRAIL_BEHAVIOR.onDeath ?? [];

    expect(effects.map(({ type }) => type)).toEqual(
      sporeTrailOffsetsOf("square").map(() => "drop-spore"),
    );
    expect(effects.map(({ target }) => target)).toEqual(
      sporeTrailOffsetsOf("square"),
    );
    // Une ligne droite devant la fleur, case après case, sans trou.
    expect(sporeTrailOffsetsOf("square")).toEqual(
      Array.from({ length: SPORE_TRAIL_RANGE }, (_, step) => ({
        x: 0,
        y: -(step + 1),
      })),
    );
    // Aucune cible au-delà de ce qu'un effet a le droit d'atteindre.
    expect(SPORE_TRAIL_RANGE).toBeLessThanOrEqual(EFFECT_LIMITS.reach);
    expect(SPORE_TRAIL_CARD.rulesText.square).toContain(
      `devant elle, jusqu’à ${SPORE_TRAIL_RANGE} cases`,
    );
    expect(SPORE_TRAIL_CARD.behaviors).toContain(SPORE_TRAIL_BEHAVIOR);
    // Les deux formes de dépôt cohabitent dans le catalogue de comportements.
    expect(SPORE_TRAIL_BEHAVIOR.id).not.toBe(SPORE_POWER.behavior.id);
  });

  it("names the plants that make a spore grow, the way the rule picks them", () => {
    const texts = [SPORE_POWER.rulesText, SPORE_TRAIL_CARD.rulesText.square];

    for (const origin of CELL_ORIGINS) {
      const named = CELL_ORIGIN_RULES_TEXT[origin];
      for (const text of texts) {
        expect(text.includes(named), `${origin} in "${text}"`).toBe(
          SPORE_GERMINATING_ORIGINS.includes(origin),
        );
      }
    }
  });

  it("says a diagonal does not count when the rule leaves diagonals out", () => {
    const diagonal = sporeGerminationNeighborsOf("square").some(
      ({ x, y }) => x !== 0 && y !== 0,
    );

    for (const text of [
      SPORE_POWER.rulesText,
      SPORE_TRAIL_CARD.rulesText.square,
    ]) {
      expect(text.includes("pas en diagonale")).toBe(!diagonal);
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
        SPORE_TRAIL_POWER,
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

  it("states the reproduction points a sprout really starts with", () => {
    const sprout = BUILTIN_ESSENCE_DEFINITIONS.find(
      ({ id }) => id === "mushroom-sprout",
    )!;

    expect(MUSHROOM_SPROUT_CARD.rulesText).toContain(
      `avec ${sprout.initialState.reproductionPoints} de reproductibilité`,
    );
  });
});
