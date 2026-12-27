import { describe, expect, it } from "vitest";
import { CARD_DEFINITIONS } from "@/shared/content/cards/Card.catalog";
import { cardDraftCells } from "@/shared/content/cards/CustomCard";
import { World } from "../../Core/ECS/World";
import { createBehaviorCatalog, createEssenceCatalog } from "../../Plants/main";
import {
  CardCatalog,
  CardCatalogResource,
} from "../Resources/CardCatalog.resource";
import { handCards } from "./HandCards";

function setup() {
  const world = new World();
  const behaviors = createBehaviorCatalog(
    CARD_DEFINITIONS.flatMap((definition) => definition.behaviors ?? []),
  );
  const catalog = new CardCatalog(createEssenceCatalog(behaviors));
  world.resources.add(CardCatalogResource, catalog);
  return { world, catalog };
}

describe("handCards", () => {
  it("lists the cards of the hand in its order", () => {
    const { world, catalog } = setup();
    const [first, second] = catalog.cards;
    const hand = {
      cardIds: [second!.id, first!.id],
      ownCardIds: [],
      revision: 0,
    };

    expect(handCards(world, hand).map(({ card }) => card)).toEqual([
      second,
      first,
    ]);
  });

  it("marks the cards the player created during the game", () => {
    const { world, catalog } = setup();
    const [locked, created] = catalog.cards;
    const hand = {
      cardIds: [locked!.id, created!.id],
      ownCardIds: [created!.id],
      revision: 0,
    };

    expect(handCards(world, hand).map(({ own }) => own)).toEqual([false, true]);
  });

  it("says which cards the creator can redraw", () => {
    const { world, catalog } = setup();
    const hand = {
      cardIds: catalog.cards.map(({ id }) => id),
      ownCardIds: [],
      revision: 0,
    };

    for (const { card, editable } of handCards(world, hand)) {
      expect(editable).toBe(cardDraftCells(card) !== null);
    }
  });

  it("skips a card whose definition has not arrived yet", () => {
    const { world, catalog } = setup();
    const known = catalog.cards[0]!;
    const hand = {
      cardIds: ["custom:not-received-yet", known.id],
      ownCardIds: [],
      revision: 0,
    };

    expect(handCards(world, hand).map(({ card }) => card.id)).toEqual([
      known.id,
    ]);
  });
});
