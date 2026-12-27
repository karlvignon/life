import { describe, expect, it } from "vitest";
import { BUILT_IN_CARDS, deckIssues } from "../../deck";
import { GRID_KINDS } from "../../map/mapGrid";
import { createMatchContent } from "../../matchContent";
import { CardFactory } from "../CardFactory";
import { CARD_COST } from "../CardCostTable";
import { cardPowersOf } from "../CardPower";
import { LOOT_CARDS } from "./loot.cards";

describe.each(GRID_KINDS)("loot cards on a %s grid", (gridKind) => {
  const { cards, behaviors, essences } = createMatchContent({}, [], gridKind);
  const loots = cards.cards.filter(({ loot }) => loot);

  it("are one single-use card per power, which gives it to a living cell", () => {
    expect(loots.map(({ id }) => id)).toEqual(LOOT_CARDS.map(({ id }) => id));
    const powers = cardPowersOf(gridKind);
    expect(loots).toHaveLength(powers.length);
    powers.forEach((power, rank) => {
      const card = loots[rank]!;
      expect(card.consumable).toBe(true);
      expect(card.inStartingHand).toBe(false);
      expect(card.pattern.getCells()).toHaveLength(1);
      expect(power.familyIds).toContain(card.familyId);
      expect(card.rulesText).toBe(power.rulesText);
      expect(card.patternAnnotations.map(({ powerIds }) => powerIds)).toEqual([
        [power.id],
      ]);
      // Rien n'est posé : elle ne porte rien et ne paie aucune cellule.
      expect(card.behaviors).toEqual([]);
      expect(card.staminaCost).toBe(CARD_COST.power);
      expect(card.graft).toEqual({
        power,
        behavior: {
          behaviorId: power.behavior.id,
          inheritanceRemaining: power.behavior.inheritableScore,
        },
      });
      // La version de cette grille, pas celle des carrés.
      expect(behaviors.find(power.behavior.id)).toEqual(power.behavior);
    });
  });

  it("refuses to give a power the game does not have", () => {
    const factory = new CardFactory(
      cards.families,
      essences,
      undefined,
      gridKind,
    );
    expect(() =>
      factory.create({ ...LOOT_CARDS[0]!, graft: { powerId: "nope" } }),
    ).toThrow(/unknown power/);
  });
});

describe("loot cards and decks", () => {
  it("never mix", () => {
    expect(BUILT_IN_CARDS.some(({ loot }) => loot)).toBe(false);
    for (const { id } of LOOT_CARDS) {
      expect(deckIssues([id], [])).toEqual(["unknown-card"]);
    }
  });
});
