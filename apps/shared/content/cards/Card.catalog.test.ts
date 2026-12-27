import { describe, expect, it } from "vitest";
import { DECK_SIZE, DEFAULT_DECK } from "../deck";
import { FAMILY_LIFE } from "../essences";
import { createMatchContent } from "../matchContent";
import { CARD_DEFINITIONS, ESSENCE_DEFINITIONS } from "./Card.catalog";
import { CARD_COST, cellCost, countCardPowers } from "./CardCost";
import type { Card } from "./Card";
import { CardCatalog } from "./CardCatalog";
import {
  cardDraftCells,
  createCustomCard,
  customCardIssues,
} from "./CustomCard";

/** Le contenu du jeu tel qu'il est livré, avec son vrai barème. */
describe("cards of the game", () => {
  const { essences } = createMatchContent();
  const catalog = new CardCatalog(essences, {
    selectableFamilyIds: ESSENCE_DEFINITIONS.map(({ id }) => id),
  });

  it("cost what their content is worth, never above the maximum", () => {
    for (const definition of CARD_DEFINITIONS) {
      const card = catalog.getCard(definition.id)!;
      // Une carte behavior ne pose rien : elle paie son pouvoir, sans cellule.
      const cells = card.graft
        ? 0
        : card.pattern
            .getCells()
            .reduce((sum, { essence }) => sum + cellCost(essence.familyId), 0);
      const grafted = card.graft ? CARD_COST.power : 0;
      expect(card.staminaCost, card.id).toBe(
        cells +
          grafted +
          card.assignedEssences.length * CARD_COST.assignedEssence +
          countCardPowers(
            definition.behaviors,
            definition.patterns?.square?.cells,
          ) *
            CARD_COST.power,
      );
      expect(card.staminaCost, card.id).toBeGreaterThan(0);
      expect(card.staminaCost, card.id).toBeLessThanOrEqual(CARD_COST.maximum);
    }
  });

  it("can each be redrawn in the card creator, as the same card", () => {
    const playable = createMatchContent().cards;
    const drawn = (card: Card) => {
      const shared = card.behaviors
        .map(({ behaviorId }) => behaviorId)
        // La portée de semis n'est pas un pouvoir : le créateur donne la sienne.
        .filter((id) => !id.startsWith("seed-range"));
      const cells = card.pattern.getCells();
      // Le créateur recadre le dessin sur ses cellules.
      const left = Math.min(...cells.map(({ x }) => x));
      const top = Math.min(...cells.map(({ y }) => y));
      return cells.map(({ x, y, essence, behaviors }) => ({
        x: x - left,
        y: y - top,
        essenceId: essence.id,
        behaviorIds: [
          ...new Set([
            ...shared,
            ...behaviors.map(({ behaviorId }) => behaviorId),
          ]),
        ].sort(),
      }));
    };
    const redrawn = playable.cards.filter(
      ({ familyId, graft }) =>
        !graft && playable.getFamily(familyId)?.creatable,
    );
    // Le créateur dessine des plantes : une carte behavior n'en a pas.
    for (const card of playable.cards.filter(({ graft }) => graft)) {
      expect(cardDraftCells(card), card.id).toBeNull();
    }
    expect(redrawn.map(({ id }) => id)).toEqual(
      expect.arrayContaining([...DEFAULT_DECK]),
    );

    for (const card of redrawn) {
      const cells = cardDraftCells(card);
      expect(cells, card.id).not.toBeNull();
      const draft = {
        id: `custom:${card.id}`,
        label: card.label,
        cells: cells!,
      };
      expect(customCardIssues(draft), card.id).toEqual([]);
      const copy = createMatchContent().cards.addCard(createCustomCard(draft));

      expect(copy.staminaCost, card.id).toBe(card.staminaCost);
      expect(drawn(copy), card.id).toEqual(drawn(card));
    }
  });

  it("give a new player a deck to start with", () => {
    expect(DEFAULT_DECK.length).toBeGreaterThan(0);
    expect(DEFAULT_DECK.length).toBeLessThanOrEqual(DECK_SIZE);
  });

  it("put cells on the map with the life of their family, whatever their essence", () => {
    const families = new Set<string>();
    for (const card of catalog.cards) {
      for (const { essence } of card.pattern.getCells()) {
        const life = FAMILY_LIFE[essence.familyId];
        if (life === undefined) continue;
        families.add(essence.familyId);
        expect(essence.initialState, essence.id).toMatchObject({
          life,
          maximumLife: life,
        });
      }
    }
    expect([...families].sort()).toEqual(Object.keys(FAMILY_LIFE).sort());
  });
});
