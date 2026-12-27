import { describe, expect, it } from "vitest";
import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import {
  COLLECTION_SIZE,
  collectionCardDraft,
  collectionCardOf,
  DEFAULT_DECK,
  type CollectionCard,
} from "@/shared/content/deck";
import type { GridKind } from "@/shared/content/map/grid";
import { BLUE_TEAM_ID } from "@/shared/content/roster";
import { GameEngine } from "../../../engine/engine";
import type { Stores } from "../../services";
import { loadAccountCards } from "../deck.service";
import { freshEmail } from "./accountServiceContract";

/**
 * Domaine des comptes que cette suite ouvre. Le sien : deux suites qui
 * tournent en même temps ne retirent pas les comptes l'une de l'autre.
 */
export const CARDS_TEST_EMAIL_DOMAIN = "@cards.life.test";

/** Type de grille des dessins de cette suite, sauf mention contraire. */
const GRID: GridKind = "square";
const OTHER_GRID: GridKind = "hex";

let sequence = 0;
/** Un dessin que personne n'a gardé, même dans une base qui a déjà servi. */
function freshDrawing(label = "Mine"): CustomCardDraft {
  sequence += 1;
  return {
    id: `custom:contract-${Date.now()}-${sequence}`,
    label,
    cells: [
      { x: 0, y: 0, familyId: "flora" },
      {
        x: 1,
        y: 0,
        familyId: "flora",
        essenceId: "flora",
        powerIds: ["poison"],
      },
    ],
  };
}

/** Un autre dessin que `freshDrawing`. */
function otherDrawing(label: string): CustomCardDraft {
  return {
    ...freshDrawing(label),
    cells: [
      { x: 2, y: 2, familyId: "mushroom" },
      { x: 3, y: 2, familyId: "mushroom" },
    ],
  };
}

/** Un troisième dessin. */
const THIRD_CELLS: CustomCardDraft["cells"] = [
  { x: 0, y: 0, familyId: "tree" },
  { x: 0, y: 1, familyId: "tree" },
];

/** La carte gardée depuis ce dessin, fait sur une grille `gridKind`. */
const keptAs = (
  drawing: CustomCardDraft,
  gridKind: GridKind = GRID,
): CollectionCard => collectionCardOf(drawing, gridKind);

/** Une carte que personne n'a gardée, dessinée sur la grille de la suite. */
const freshCard = (label?: string) => keptAs(freshDrawing(label));

/**
 * Ce que tout gardien des cartes des comptes doit faire, en base ou en
 * mémoire : collection et deck. `open` est appelé une fois par test ; `skip`
 * saute la suite (pas de base).
 */
export function accountCardsContract(
  name: string,
  open: () => Stores,
  skip = false,
): void {
  const account = async (stores: Stores): Promise<string> => {
    const created = await stores.accounts.create({
      email: freshEmail(CARDS_TEST_EMAIL_DOMAIN),
      passwordHash: "scrypt$00$11",
      displayName: "Ada",
    });
    return created!.id;
  };

  describe.skipIf(skip)(`${name} — collection`, () => {
    it("starts empty", async () => {
      const stores = open();

      expect(await stores.collection.list(await account(stores))).toEqual([]);
    });

    it("keeps the cards of an account, oldest first, as they were drawn", async () => {
      const stores = open();
      const ada = await account(stores);
      const [first, second, third] = [
        freshCard("First"),
        freshCard("Second"),
        freshCard("Third"),
      ];

      expect(await stores.collection.add(ada, first)).toBe("added");
      expect(await stores.collection.add(ada, second)).toBe("added");
      expect(await stores.collection.add(ada, third)).toBe("added");

      expect(await stores.collection.list(ada)).toEqual([first, second, third]);
    });

    it("leaves out what the game no longer has, so that a match can take the card", async () => {
      const stores = open();
      const ada = await account(stores);
      const cell = { x: 0, y: 0, familyId: "mushroom" };
      const flower = { x: 1, y: 0, familyId: "flora" };
      const [sprout, trail] = [freshDrawing(), freshDrawing()];
      await stores.collection.add(
        ada,
        keptAs({
          ...sprout,
          cells: [{ ...cell, essenceId: "mushroom-sprout" }],
        }),
      );
      await stores.collection.add(
        ada,
        keptAs({
          ...trail,
          cells: [{ ...flower, powerIds: ["spore-trail", "poison"] }],
        }),
      );

      const { created } = await loadAccountCards(stores, ada);

      expect(created).toEqual([
        keptAs({ ...sprout, cells: [cell] }),
        keptAs({ ...trail, cells: [{ ...flower, powerIds: ["poison"] }] }),
      ]);
      const engine = new GameEngine();
      engine.addPlayer("ada", {
        teamId: BLUE_TEAM_ID,
        hand: [sprout.id, trail.id],
        cards: created.map((card) => collectionCardDraft(card, GRID)!),
      });
      expect(engine.state.players.get("ada")!.hand).toEqual([
        sprout.id,
        trail.id,
      ]);
    });

    it("keeps each account's cards apart", async () => {
      const stores = open();
      const [ada, eve] = [await account(stores), await account(stores)];
      const [hers, his] = [freshCard(), freshCard()];
      await stores.collection.add(ada, hers);
      await stores.collection.add(eve, his);

      expect(await stores.collection.list(ada)).toEqual([hers]);
      expect(await stores.collection.list(eve)).toEqual([his]);
    });

    it("refuses a card whose id is already kept, by this account or another", async () => {
      const stores = open();
      const [ada, eve] = [await account(stores), await account(stores)];
      const card = freshCard();
      await stores.collection.add(ada, card);

      expect(
        await stores.collection.add(ada, { ...card, label: "Again" }),
      ).toBe("taken");
      expect(
        await stores.collection.add(eve, { ...card, label: "Stolen" }),
      ).toBe("taken");
      expect(await stores.collection.list(ada)).toEqual([card]);
      expect(await stores.collection.list(eve)).toEqual([]);
    });

    it("holds as many cards as a collection may, and not one more", async () => {
      const stores = open();
      const [ada, eve] = [await account(stores), await account(stores)];
      for (let kept = 0; kept < COLLECTION_SIZE; kept += 1) {
        expect(await stores.collection.add(ada, freshCard())).toBe("added");
      }

      expect(await stores.collection.add(ada, freshCard())).toBe("full");
      expect(await stores.collection.list(ada)).toHaveLength(COLLECTION_SIZE);
      // La limite est celle d'un compte.
      expect(await stores.collection.add(eve, freshCard())).toBe("added");
    });

    it("removes a card, which frees its place and its id", async () => {
      const stores = open();
      const ada = await account(stores);
      const [first, second] = [freshCard(), freshCard()];
      await stores.collection.add(ada, first);
      await stores.collection.add(ada, second);

      expect(await stores.collection.remove(ada, first.id)).toBe(true);

      expect(await stores.collection.list(ada)).toEqual([second]);
      expect(await stores.collection.add(ada, first)).toBe("added");
      expect(await stores.collection.list(ada)).toEqual([second, first]);
    });

    it("removes nothing for a card the account does not have", async () => {
      const stores = open();
      const [ada, eve] = [await account(stores), await account(stores)];
      const card = freshCard();
      await stores.collection.add(ada, card);

      expect(await stores.collection.remove(eve, card.id)).toBe(false);
      expect(await stores.collection.remove(ada, "custom:nobody")).toBe(false);
      expect(await stores.collection.list(ada)).toEqual([card]);
    });

    it("saves a new drawing as a card of its own", async () => {
      const stores = open();
      const ada = await account(stores);
      const [first, second] = [freshDrawing("First"), otherDrawing("Second")];

      expect(await stores.collection.save(ada, first, GRID)).toBe(first.id);
      expect(await stores.collection.save(ada, second, GRID)).toBe(second.id);

      expect(await stores.collection.list(ada)).toEqual([
        keptAs(first),
        keptAs(second),
      ]);
    });

    it("saves a drawing it already keeps over the kept card, never twice", async () => {
      const stores = open();
      const [ada, eve] = [await account(stores), await account(stores)];
      const [kept, other] = [freshDrawing("Kept"), otherDrawing("Other")];
      await stores.collection.add(ada, keptAs(kept));
      await stores.collection.add(ada, keptAs(other));
      // Le même dessin, ailleurs dans la grille, sous un autre nom.
      const again = {
        ...freshDrawing("Again"),
        cells: [...kept.cells]
          .reverse()
          .map((cell) => ({ ...cell, x: cell.x + 2, y: cell.y + 1 })),
      };

      expect(await stores.collection.save(ada, again, GRID)).toBe(kept.id);

      // La carte gardée garde son identifiant, son rang et son nom.
      expect(await stores.collection.list(ada)).toEqual([
        keptAs({ ...kept, cells: again.cells }),
        keptAs(other),
      ]);
      // Chaque compte a les siennes : le même dessin s'ajoute chez un autre.
      expect(await stores.collection.save(eve, again, GRID)).toBe(again.id);
      expect(await stores.collection.list(eve)).toEqual([keptAs(again)]);
    });

    it("saves the next version of a card over the one it names", async () => {
      const stores = open();
      const ada = await account(stores);
      const [first, second, twin] = [
        freshDrawing("First"),
        otherDrawing("Second"),
        freshDrawing("Twin"),
      ];
      await stores.collection.add(ada, keptAs(first));
      await stores.collection.add(ada, keptAs(second));
      const next = { ...freshDrawing("Next"), cells: THIRD_CELLS };

      expect(await stores.collection.save(ada, next, GRID, first.id)).toBe(
        first.id,
      );
      expect(await stores.collection.list(ada)).toEqual([
        keptAs({ ...first, cells: THIRD_CELLS }),
        keptAs(second),
      ]);

      // Devenue le dessin d'une autre carte gardée, elle seule le garde.
      expect(
        await stores.collection.save(
          ada,
          { ...twin, cells: second.cells },
          GRID,
          first.id,
        ),
      ).toBe(first.id);
      expect(await stores.collection.list(ada)).toEqual([
        keptAs({ ...first, cells: second.cells }),
      ]);
    });

    it("adds the card when the one it names is no longer kept", async () => {
      const stores = open();
      const [ada, eve] = [await account(stores), await account(stores)];
      const [hers, his] = [freshDrawing("Hers"), otherDrawing("His")];
      await stores.collection.add(eve, keptAs(his));
      const next = { ...freshDrawing("Next"), cells: THIRD_CELLS };

      // Ni une carte retirée, ni celle d'un autre compte ne se remplacent.
      expect(await stores.collection.save(ada, hers, GRID, "custom:gone")).toBe(
        hers.id,
      );
      expect(await stores.collection.save(ada, next, GRID, his.id)).toBe(
        next.id,
      );

      expect(await stores.collection.list(ada)).toEqual([
        keptAs(hers),
        keptAs(next),
      ]);
      expect(await stores.collection.list(eve)).toEqual([keptAs(his)]);
    });

    it("saves over a kept card when the collection is full, and adds none", async () => {
      const stores = open();
      const ada = await account(stores);
      const kept = otherDrawing("Kept");
      await stores.collection.add(ada, keptAs(kept));
      for (let count = 1; count < COLLECTION_SIZE; count += 1) {
        await stores.collection.add(
          ada,
          keptAs({
            ...freshDrawing(),
            // Un dessin par carte : aucune ne remplace l'autre.
            cells: [
              { x: count % 5, y: Math.floor(count / 5), familyId: "tree" },
            ],
          }),
        );
      }

      expect(
        await stores.collection.save(ada, freshDrawing(), GRID),
      ).toBeNull();
      expect(
        await stores.collection.save(
          ada,
          { ...freshDrawing(), cells: THIRD_CELLS },
          GRID,
          kept.id,
        ),
      ).toBe(kept.id);
      const cards = await stores.collection.list(ada);
      expect(cards).toHaveLength(COLLECTION_SIZE);
      expect(cards[0]).toEqual(keptAs({ ...kept, cells: THIRD_CELLS }));
    });

    it("keeps one drawing per grid kind on the card a new version names", async () => {
      const stores = open();
      const ada = await account(stores);
      const kept = freshDrawing("Kept");
      await stores.collection.add(ada, keptAs(kept));
      const onOtherGrid = { ...freshDrawing("Next"), cells: THIRD_CELLS };

      expect(
        await stores.collection.save(ada, onOtherGrid, OTHER_GRID, kept.id),
      ).toBe(kept.id);

      // Le dessin fait sur l'autre grille s'ajoute au sien, sans le remplacer.
      expect(await stores.collection.list(ada)).toEqual([
        {
          id: kept.id,
          label: kept.label,
          drawings: { [GRID]: kept.cells, [OTHER_GRID]: THIRD_CELLS },
        },
      ]);
    });

    it("takes the same cells drawn on another grid for another drawing", async () => {
      const stores = open();
      const ada = await account(stores);
      const kept = freshDrawing("Kept");
      await stores.collection.add(ada, keptAs(kept));
      const sameCells = { ...freshDrawing("Elsewhere"), cells: kept.cells };

      expect(await stores.collection.save(ada, sameCells, OTHER_GRID)).toBe(
        sameCells.id,
      );

      expect(await stores.collection.list(ada)).toEqual([
        keptAs(kept),
        keptAs(sameCells, OTHER_GRID),
      ]);
    });

    it("keeps a card that shares a drawing but has another one of its own", async () => {
      const stores = open();
      const ada = await account(stores);
      const [edited, alone, both] = [
        freshDrawing("Edited"),
        otherDrawing("Alone"),
        freshDrawing("Both"),
      ];
      await stores.collection.add(ada, keptAs(edited));
      await stores.collection.add(ada, keptAs(alone));
      await stores.collection.add(ada, {
        id: both.id,
        label: both.label,
        drawings: { [GRID]: alone.cells, [OTHER_GRID]: THIRD_CELLS },
      });

      // `edited` prend le dessin que gardent déjà `alone` et `both`.
      expect(
        await stores.collection.save(
          ada,
          { ...freshDrawing(), cells: alone.cells },
          GRID,
          edited.id,
        ),
      ).toBe(edited.id);

      // `alone` n'avait que ce dessin ; `both` reste, pour son autre dessin.
      expect((await stores.collection.list(ada)).map(({ id }) => id)).toEqual([
        edited.id,
        both.id,
      ]);
    });

    it("has nothing for an id no account can have", async () => {
      const stores = open();

      expect(await stores.collection.list("not-an-id")).toEqual([]);
      expect(await stores.collection.remove("not-an-id", "custom:x")).toBe(
        false,
      );
    });
  });

  describe.skipIf(skip)(`${name} — decks`, () => {
    it("has no deck for an account that never saved one", async () => {
      const stores = open();

      expect(await stores.decks.find(await account(stores))).toBeNull();
      expect(await stores.decks.find("not-an-id")).toBeNull();
    });

    it("keeps the cards of a deck in their order", async () => {
      const stores = open();
      const ada = await account(stores);

      await stores.decks.save(ada, ["tree:cell", "custom:abc", "flora:cell"]);

      expect(await stores.decks.find(ada)).toEqual([
        "tree:cell",
        "custom:abc",
        "flora:cell",
      ]);
    });

    it("replaces the deck of an account, and only its own", async () => {
      const stores = open();
      const [ada, eve] = [await account(stores), await account(stores)];
      await stores.decks.save(ada, ["tree:cell"]);
      await stores.decks.save(eve, ["flora:cell"]);

      await stores.decks.save(ada, ["mushroom:cell", "tree:cell"]);

      expect(await stores.decks.find(ada)).toEqual([
        "mushroom:cell",
        "tree:cell",
      ]);
      expect(await stores.decks.find(eve)).toEqual(["flora:cell"]);
    });
  });

  describe.skipIf(skip)(`${name} — loadAccountCards`, () => {
    it("gives a new account the default deck and an empty collection", async () => {
      const stores = open();

      expect(await loadAccountCards(stores, await account(stores))).toEqual({
        created: [],
        deck: { cardIds: DEFAULT_DECK, createdCards: [] },
      });
    });

    it("gives the saved deck with the created cards it names", async () => {
      const stores = open();
      const ada = await account(stores);
      const [inDeck, aside] = [freshCard(), freshCard()];
      await stores.collection.add(ada, inDeck);
      await stores.collection.add(ada, aside);
      await stores.decks.save(ada, [inDeck.id, DEFAULT_DECK[0]!]);

      expect(await loadAccountCards(stores, ada)).toEqual({
        created: [inDeck, aside],
        deck: { cardIds: [inDeck.id, DEFAULT_DECK[0]], createdCards: [inDeck] },
      });
    });

    it("leaves a removed card out of the deck", async () => {
      const stores = open();
      const ada = await account(stores);
      const card = freshCard();
      await stores.collection.add(ada, card);
      await stores.decks.save(ada, [card.id, DEFAULT_DECK[0]!]);

      await stores.collection.remove(ada, card.id);

      expect((await loadAccountCards(stores, ada)).deck).toEqual({
        cardIds: [DEFAULT_DECK[0]],
        createdCards: [],
      });
    });
  });
}
