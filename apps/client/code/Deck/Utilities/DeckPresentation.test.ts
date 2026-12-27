import { describe, expect, it } from "vitest";
import { cellCost } from "@/shared/content/cards/CardCost";
import {
  createCustomCard,
  customCardCost,
} from "@/shared/content/cards/CustomCard";
import {
  BUILT_IN_CARDS,
  COLLECTION_SIZE,
  collectionCardDraft,
  DECK_SIZE,
  DEFAULT_DECK,
  type CardDrawing,
  type CollectionCard,
} from "@/shared/content/deck";
import { createMatchContent } from "@/shared/content/matchContent";
import { contentMessage, literal, message } from "../../Core/I18n/Message";
import type { DeckScreenState } from "../Types/DeckScreen.type";
import { presentDeck } from "./DeckPresentation";

const OWN_CELLS: CardDrawing = [
  { x: 0, y: 0, familyId: "flora" },
  { x: 1, y: 0, familyId: "flora" },
];
const OWN: CollectionCard = {
  id: "custom:own",
  label: "Mine",
  drawings: { square: OWN_CELLS },
};
/** Un dessin que le jeu ne sait pas faire : sa famille n'existe pas. */
const BROKEN: CollectionCard = {
  id: "custom:broken",
  label: "Broken",
  drawings: { square: [{ x: 0, y: 0, familyId: "nobody" }] },
};

const ids = BUILT_IN_CARDS.map(({ id }) => id);
const catalog = createMatchContent().cards;
const FLORA = contentMessage(
  "families.flora.label",
  catalog.getFamily("flora")!.label,
);

function state(overrides: Partial<DeckScreenState> = {}): DeckScreenState {
  return {
    kind: "deck",
    collection: { cards: [OWN], deck: DEFAULT_DECK },
    deck: DEFAULT_DECK,
    busy: false,
    notice: null,
    ...overrides,
  };
}

describe("presentDeck", () => {
  it("says it is loading until the collection is there", () => {
    const view = presentDeck(state({ collection: null, deck: [], busy: true }));

    expect(view.subtitle).toEqual(message("deck:loading"));
    expect(view.gameTitle).toBeNull();
    expect(view.ownTitle).toBeNull();
    expect(view.gameCards).toEqual([]);
    expect(view.ownCards).toEqual([]);
    expect(view.save.enabled).toBe(false);
  });

  it("says so when the collection could not be loaded", () => {
    const view = presentDeck(state({ collection: null, deck: [] }));

    expect(view.subtitle).toEqual(message("deck:unavailable"));
    expect(view.save.enabled).toBe(false);
  });

  it("counts the cards of the deck against its size", () => {
    expect(presentDeck(state()).subtitle).toEqual(
      message("deck:size", {
        current: DEFAULT_DECK.length,
        maximum: DECK_SIZE,
      }),
    );
  });

  it("lists every game card with its name, family and cost, marking those of the deck", () => {
    const view = presentDeck(state());

    expect(view.gameCards.map(({ cardId }) => cardId)).toEqual(ids);
    for (const line of view.gameCards) {
      const card = catalog.getCard(line.cardId)!;
      expect(line).toEqual({
        cardId: card.id,
        label: contentMessage(`cards.${card.id}.label`, card.label),
        family: contentMessage(
          `families.${card.familyId}.label`,
          catalog.getFamily(card.familyId)!.label,
        ),
        color: card.essence.color,
        cost: card.staminaCost,
        inDeck: DEFAULT_DECK.includes(card.id),
        selectable: true,
        removable: false,
      });
    }
  });

  it("lists the cards the player created, which can be removed", () => {
    const view = presentDeck(state({ deck: [...DEFAULT_DECK, OWN.id] }));

    expect(view.ownTitle).toEqual(
      message("deck:ownCards.title", { current: 1, maximum: COLLECTION_SIZE }),
    );
    expect(view.ownCards).toEqual([
      {
        cardId: OWN.id,
        label: literal("Mine"),
        family: FLORA,
        color: catalog.getFamily("flora")!.essence.color,
        cost: customCardCost(collectionCardDraft(OWN, "square")!),
        inDeck: true,
        selectable: true,
        removable: true,
      },
    ]);
    expect(view.ownCards[0]!.cost).toBe(OWN_CELLS.length * cellCost("flora"));
  });

  it("shows a card drawn for another grid only as the card it makes there", () => {
    const onHex: CollectionCard = {
      id: "custom:on-hex",
      label: "On hex",
      drawings: { hex: OWN_CELLS },
    };
    const made = createMatchContent(
      undefined,
      [],
      "hex",
    ).cards.checkCreatedCard(
      createCustomCard(collectionCardDraft(onHex, "hex")!, "hex"),
    );
    if (!made.accepted) throw new Error("the hex drawing makes no card");

    const [line] = presentDeck(
      state({ collection: { cards: [onHex], deck: DEFAULT_DECK } }),
    ).ownCards;

    expect(line).toMatchObject({
      cardId: onHex.id,
      label: literal("On hex"),
      family: FLORA,
      cost: made.card.staminaCost,
      selectable: true,
      removable: true,
    });
  });

  it("lets no card in once the deck is full, but any card out", () => {
    const full = ids.slice(0, DECK_SIZE);
    const view = presentDeck(state({ deck: full }));

    for (const line of [...view.gameCards, ...view.ownCards]) {
      expect(line.selectable).toBe(full.includes(line.cardId));
    }
  });

  it("shows a created card the game no longer makes, which only goes out", () => {
    const collection = { cards: [BROKEN], deck: DEFAULT_DECK };
    const out = presentDeck(state({ collection })).ownCards[0]!;
    const inside = presentDeck(
      state({ collection, deck: [...DEFAULT_DECK, BROKEN.id] }),
    ).ownCards[0]!;

    expect(out).toMatchObject({
      label: literal("Broken"),
      family: message("deck:card.unplayable"),
      selectable: false,
      removable: true,
    });
    expect(inside).toMatchObject({ inDeck: true, selectable: true });
  });

  it("offers to save a valid deck that differs from the saved one", () => {
    const changed = [...DEFAULT_DECK, OWN.id];

    expect(presentDeck(state()).save.enabled).toBe(false);
    expect(presentDeck(state({ deck: changed })).save.enabled).toBe(true);
    // Le même deck dans un autre ordre est un autre deck.
    const collection = { cards: [OWN], deck: ids.slice(0, 2) };
    const reversed = [...collection.deck].reverse();
    expect(
      presentDeck(state({ collection, deck: collection.deck })).save.enabled,
    ).toBe(false);
    expect(
      presentDeck(state({ collection, deck: reversed })).save.enabled,
    ).toBe(true);
  });

  it("says why a deck cannot be saved", () => {
    const view = presentDeck(state({ deck: [] }));

    expect(view.save.enabled).toBe(false);
    expect(view.hints).toEqual([message("deck:issue.empty")]);
  });

  it("has nothing to say about a deck that can be saved", () => {
    // Le spawn est posé au lancement : aucune carte d'ouverture n'est requise.
    const view = presentDeck(state({ deck: ids.slice(0, 2) }));

    expect(view.hints).toEqual([]);
    expect(view.save.enabled).toBe(true);
    expect(presentDeck(state()).hints).toEqual([]);
  });

  it("freezes everything while a request is on its way", () => {
    const view = presentDeck(
      state({ deck: [...DEFAULT_DECK, OWN.id], busy: true }),
    );

    expect(view.save.enabled).toBe(false);
    for (const line of [...view.gameCards, ...view.ownCards]) {
      expect(line.selectable).toBe(false);
      expect(line.removable).toBe(false);
    }
  });
});
