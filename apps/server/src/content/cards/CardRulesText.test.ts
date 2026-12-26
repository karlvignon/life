import { ATTRIBUTES } from "../attributes";
import { CARD_DEFINITIONS } from "./Card.catalog";
import {
  CARD_POWERS,
  DUPLICATION_POWER,
  EXPLOSIVE_POWER,
  GUARDIAN_POWER,
  HEAL_POWER,
  POISON_POWER,
  VITALITY_POWER,
  type CardPowerDefinition,
} from "./CardPower";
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

  it("covers every power of the game", () => {
    expect(CARD_POWERS.map(({ id }) => id).sort()).toEqual(
      [
        DUPLICATION_POWER,
        EXPLOSIVE_POWER,
        GUARDIAN_POWER,
        HEAL_POWER,
        POISON_POWER,
        VITALITY_POWER,
      ]
        .map(({ id }) => id)
        .sort(),
    );
  });

  it("states the seed range a starting card really opens", () => {
    const starters = CARD_DEFINITIONS.filter(({ rulesText }) =>
      rulesText?.includes("portée de semis de"),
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
