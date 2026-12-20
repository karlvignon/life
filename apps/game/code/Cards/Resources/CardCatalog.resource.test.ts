import { describe, expect, it } from "vitest";
import {
  CARD_DEFINITIONS,
  ESSENCE_DEFINITIONS,
} from "@/shared/cards/Card.catalog";
import type { CardDefinition } from "@/shared/cards/Card.type";
import { CARD_COST, countCardPowers } from "@/shared/cards/CardCost";
import { cardPattern } from "@/shared/cards/CardPattern";
import {
  BIRTH_SHAPES,
  DEFAULT_FAMILY_BIRTH_SHAPE,
  defaultBirthShapeOf,
  layoutBirthShape,
  type BirthShapeId,
} from "@/shared/contracts/BirthShape";
import { createBehaviorCatalog, createEssenceCatalog } from "../../Plants/main";
import { CardCatalog } from "./CardCatalog.resource";

const CONTENT_BEHAVIORS = CARD_DEFINITIONS.flatMap(
  ({ behaviors }) => behaviors ?? [],
);

function createCatalogs() {
  const behaviors = createBehaviorCatalog(CONTENT_BEHAVIORS);
  return { behaviors, essences: createEssenceCatalog(behaviors) };
}

function positions(cells: ReadonlyArray<{ x: number; y: number }>) {
  return cells.map(({ x, y }) => ({ x, y }));
}

describe("CardCatalog", () => {
  it("offers the mushroom, flora and tree families by default", () => {
    const catalog = new CardCatalog(createCatalogs().essences);

    expect(catalog.families.map(({ id }) => id)).toEqual([
      "mushroom",
      "flora",
      "tree",
    ]);
    expect(new Set(catalog.cards.map(({ familyId }) => familyId))).toEqual(
      new Set(["mushroom", "flora", "tree"]),
    );
    expect(catalog.getFamily("game-of-life")).toBeUndefined();
    expect(catalog.getCard("game-of-life:glider")).toBeUndefined();
  });

  it("resolves every declared card against the game catalogs", () => {
    const { behaviors, essences } = createCatalogs();
    const catalog = new CardCatalog(essences, {
      selectableFamilyIds: ESSENCE_DEFINITIONS.map(({ id }) => id),
    });

    expect(catalog.cards).toHaveLength(CARD_DEFINITIONS.length);
    for (const card of catalog.cards) {
      expect(card.pattern.getCells().length).toBeGreaterThan(0);
      expect(essences.has(card.essence.id)).toBe(true);
      // Un comportement de carte inconnu du catalogue serait ignoré en jeu.
      for (const { behaviorId } of card.behaviors) {
        expect(behaviors.has(behaviorId), `${card.id} → ${behaviorId}`).toBe(
          true,
        );
      }
    }
  });

  it("keeps each birth card on the current birth shape of its family", () => {
    let floraShape: BirthShapeId = "ring";
    const catalog = new CardCatalog(createCatalogs().essences, {
      birthShapeOf: (familyId) =>
        familyId === "flora" ? floraShape : defaultBirthShapeOf(familyId),
    });
    const card = catalog.getCard("flora:flora-birth")!;
    expect(positions(card.pattern.getCells())).toEqual(
      layoutBirthShape("ring").parents,
    );
    expect(card.rulesText).toContain(BIRTH_SHAPES.ring.parentsText);

    floraShape = "cross";
    expect(positions(card.pattern.getCells())).toEqual(
      layoutBirthShape("cross").parents,
    );
    expect(card.rulesText).toContain(BIRTH_SHAPES.cross.parentsText);
    expect(card.id).toBe("flora:flora-birth");

    // Les autres familles ne sont pas touchées.
    expect(
      positions(catalog.getCard("tree:tree-birth")!.pattern.getCells()),
    ).toEqual(layoutBirthShape(DEFAULT_FAMILY_BIRTH_SHAPE.tree).parents);
  });

  it("rejects a birth card for a family that follows no birth shape", () => {
    expect(
      () =>
        new CardCatalog(createCatalogs().essences, {
          definitions: [
            {
              id: "static:static-birth",
              familyId: "static",
              label: "Birth pattern",
              followsBirthShape: true,
            },
          ],
        }),
    ).toThrow("has no birth shape");
  });

  it("finds cards by id and by family", () => {
    const catalog = new CardCatalog(createCatalogs().essences);

    const start = catalog.getCard("tree:start");
    expect(start).toMatchObject({
      id: "tree:start",
      familyId: "tree",
      label: "START",
    });
    expect(start?.essence.id).toBe("tree");
    expect(start?.behaviors.map(({ behaviorId }) => behaviorId)).toEqual([
      "seed-range",
      "blind-seeding",
    ]);
    expect(catalog.getCardsForFamily("tree").map(({ id }) => id)).toEqual([
      "tree:start",
      "tree:cell",
      "tree:five-cell-cross",
      "tree:tree-birth",
    ]);
    expect(catalog.getFamily("tree")?.essence.id).toBe("tree");
  });

  it("gives each pattern cell its assigned essence, the family one by default", () => {
    const catalog = new CardCatalog(createCatalogs().essences);
    const essencesOf = (cardId: string) =>
      catalog
        .getCard(cardId)!
        .pattern.getCells()
        .map(({ essence }) => essence.id);

    expect(essencesOf("mushroom:horizontal-line")).toEqual([
      "mushroom",
      "mushroom",
      "mushroom",
    ]);
    expect(essencesOf("mushroom:mushroom-sprout")).toEqual([
      "mushroom-sprout",
      "mushroom-sprout",
    ]);
    expect(
      catalog
        .getCard("mushroom:mushroom-sprout")!
        .assignedEssences.map(({ id }) => id),
    ).toEqual(["mushroom-sprout"]);
    expect(catalog.getCard("mushroom:start")!.assignedEssences).toEqual([]);

    const mixed = new CardCatalog(createCatalogs().essences, {
      definitions: [
        {
          id: "mushroom:mixed",
          familyId: "mushroom",
          label: "Mixed",
          pattern: {
            width: 3,
            height: 1,
            cells: [
              { x: 0, y: 0 },
              { x: 1, y: 0, essenceId: "mushroom-sprout" },
              { x: 2, y: 0, essenceId: "turning-mushroom" },
            ],
          },
        },
      ],
    }).getCard("mushroom:mixed")!;
    expect(mixed.pattern.getCells().map(({ essence }) => essence.id)).toEqual([
      "mushroom",
      "mushroom-sprout",
      "turning-mushroom",
    ]);
    expect(mixed.essence.id).toBe("mushroom");
    expect(mixed.staminaCost).toBe(
      3 * CARD_COST.cell + 2 * CARD_COST.assignedEssence,
    );
  });

  it("computes every card cost from its content, never above the maximum", () => {
    const catalog = new CardCatalog(createCatalogs().essences, {
      selectableFamilyIds: ESSENCE_DEFINITIONS.map(({ id }) => id),
    });

    for (const definition of CARD_DEFINITIONS) {
      const card = catalog.getCard(definition.id)!;
      expect(card.staminaCost, card.id).toBe(
        card.pattern.getCells().length * CARD_COST.cell +
          card.assignedEssences.length * CARD_COST.assignedEssence +
          countCardPowers(definition.behaviors) * CARD_COST.power,
      );
      expect(card.staminaCost, card.id).toBeGreaterThan(0);
      expect(card.staminaCost, card.id).toBeLessThanOrEqual(CARD_COST.maximum);
    }
    // Une essence assignée et un pouvoir se paient en plus des cellules.
    expect(catalog.getCard("mushroom:mushroom-sprout")!.staminaCost).toBe(
      2 * CARD_COST.cell + CARD_COST.assignedEssence,
    );
    expect(catalog.getCard("flora:poison-flora")!.staminaCost).toBe(
      CARD_COST.cell + CARD_COST.power,
    );
  });

  it("makes a birth card cost the cells of its current shape", () => {
    let floraShape: BirthShapeId = "ring";
    const card = new CardCatalog(createCatalogs().essences, {
      birthShapeOf: (familyId) =>
        familyId === "flora" ? floraShape : defaultBirthShapeOf(familyId),
    }).getCard("flora:flora-birth")!;

    for (const shapeId of ["ring", "cross", "diagonal"] as const) {
      floraShape = shapeId;
      expect(card.staminaCost).toBe(
        layoutBirthShape(shapeId).parents.length * CARD_COST.cell,
      );
    }
  });

  it("rejects an inconsistent catalog at startup", () => {
    const { essences } = createCatalogs();
    const card: CardDefinition = {
      id: "tree:start",
      familyId: "tree",
      label: "START",
      pattern: cardPattern("x=1;y=1;cells=1"),
    };

    expect(
      () => new CardCatalog(essences, { definitions: [card, card] }),
    ).toThrow("Duplicate card id: tree:start");
    expect(
      () =>
        new CardCatalog(essences, {
          definitions: [{ ...card, familyId: "unknown" }],
        }),
    ).toThrow("Unknown essence family: unknown");
    expect(
      () =>
        new CardCatalog(essences, {
          definitions: [
            { ...card, pattern: cardPattern("x=1;y=1;cells=1", "ghost") },
          ],
        }),
    ).toThrow("Unknown essence: ghost");
    expect(
      () =>
        new CardCatalog(essences, {
          definitions: [
            { ...card, pattern: cardPattern("x=1;y=1;cells=1", "flora") },
          ],
        }),
    ).toThrow("essence flora does not belong to family tree");
    expect(
      () => new CardCatalog(essences, { selectableFamilyIds: [] }),
    ).toThrow("card catalog needs at least one selectable family");
  });

  it("lists for each family the essences a created card may assign", () => {
    const catalog = new CardCatalog(createCatalogs().essences);
    const assignable = (familyId: string) =>
      catalog.getFamily(familyId)!.assignableEssences.map(({ id }) => id);

    expect(assignable("mushroom")).toEqual(["mushroom-sprout"]);
    expect(assignable("flora")).toEqual([]);
    expect(assignable("tree")).toEqual([]);
  });

  it("adds a card created during the game, with the startup checks", () => {
    const catalog = new CardCatalog(createCatalogs().essences);
    const count = catalog.cards.length;
    const definition: CardDefinition = {
      id: "custom:1",
      familyId: "mushroom",
      label: "Custom 1",
      pattern: cardPattern("x=2;y=1;cells=11", "mushroom-sprout"),
    };

    const card = catalog.addCard(definition);
    expect(catalog.getCard("custom:1")).toBe(card);
    expect(catalog.cards).toHaveLength(count + 1);
    expect(catalog.getCardsForFamily("mushroom")).toContain(card);
    expect(card.staminaCost).toBe(
      2 * CARD_COST.cell + CARD_COST.assignedEssence,
    );

    expect(() => catalog.addCard(definition)).toThrow(
      "Duplicate card id: custom:1",
    );
    expect(() =>
      catalog.addCard({ ...definition, id: "custom:2", familyId: "static" }),
    ).toThrow("Family static is not playable");
    expect(() =>
      catalog.addCard({
        ...definition,
        id: "custom:3",
        pattern: cardPattern("x=1;y=1;cells=1", "flora"),
      }),
    ).toThrow("essence flora does not belong to family mushroom");
    expect(catalog.cards).toHaveLength(count + 1);
  });

  it("rejects a card that costs more than the maximum", () => {
    const { essences } = createCatalogs();
    const side = Math.ceil(Math.sqrt(CARD_COST.maximum / CARD_COST.cell)) + 1;
    const definition: CardDefinition = {
      id: "tree:forest",
      familyId: "tree",
      label: "Forest",
      pattern: cardPattern(
        `x=${side};y=${side};cells=${"1".repeat(side ** 2)}`,
      ),
    };

    expect(side ** 2 * CARD_COST.cell).toBeGreaterThan(CARD_COST.maximum);
    expect(
      () => new CardCatalog(essences, { definitions: [definition] }),
    ).toThrow(`above the maximum of ${CARD_COST.maximum}`);
  });
});
