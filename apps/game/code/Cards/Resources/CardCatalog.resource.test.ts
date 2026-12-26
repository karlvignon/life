import { describe, expect, it } from "vitest";
import {
  CARD_DEFINITIONS,
  ESSENCE_DEFINITIONS,
} from "@/server/src/content/cards/Card.catalog";
import type { CardDefinition } from "@/server/src/content/cards/Card.type";
import {
  CARD_COST,
  countCardPowers,
} from "@/server/src/content/cards/CardCost";
import { cardPattern } from "@/server/src/content/cards/CardPattern";
import {
  DUPLICATION_POWER,
  POISON_POWER,
} from "@/server/src/content/cards/CardPower";
import {
  createCustomCard,
  customCardCost,
  type CustomCardCellDraft,
  type CustomCardDraft,
} from "@/server/src/content/cards/CustomCard";
import {
  declaredSeedRange,
  seedRangeBehavior,
} from "@/server/src/content/cards/SeedRange";
import {
  BIRTH_SHAPES,
  DEFAULT_FAMILY_BIRTH_SHAPE,
  defaultBirthShapeOf,
  layoutBirthShape,
  type BirthShapeId,
} from "@/server/src/content/birthShapes";
import { createBehaviorCatalog, createEssenceCatalog } from "../../Plants/main";
import { CardCatalog } from "./CardCatalog.resource";

const CONTENT_BEHAVIORS = CARD_DEFINITIONS.flatMap(
  ({ behaviors }) => behaviors ?? [],
);

function createCatalogs() {
  const behaviors = createBehaviorCatalog(CONTENT_BEHAVIORS);
  return { behaviors, essences: createEssenceCatalog(behaviors) };
}

/** Comportement de portée de semis que la carte donne à ses cellules. */
function seedRangeIdOf(cardId: string): string {
  const card = CARD_DEFINITIONS.find(({ id }) => id === cardId)!;
  return seedRangeBehavior(declaredSeedRange(card.behaviors)!).id;
}

/** Catalogue d'une partie lancée avec cette forme de naissance pour Flora. */
function catalogWithFloraShape(shapeId: BirthShapeId) {
  return new CardCatalog(createCatalogs().essences, {
    birthShapeOf: (familyId) =>
      familyId === "flora" ? shapeId : defaultBirthShapeOf(familyId),
  });
}

function floraBirthCard(shapeId: BirthShapeId) {
  return catalogWithFloraShape(shapeId).getCard("flora:flora-birth")!;
}

function positions(cells: ReadonlyArray<{ x: number; y: number }>) {
  return cells.map(({ x, y }) => ({ x, y }));
}

describe("CardCatalog", () => {
  it("plays mushroom, flora, tree and fixture cards by default", () => {
    const catalog = new CardCatalog(createCatalogs().essences);

    expect(catalog.families.map(({ id }) => id)).toEqual([
      "mushroom",
      "flora",
      "tree",
      "fixture",
    ]);
    expect(new Set(catalog.cards.map(({ familyId }) => familyId))).toEqual(
      new Set(["mushroom", "flora", "tree", "fixture"]),
    );
    // Fixture se joue mais ne se choisit pas en créant une carte.
    expect(catalog.creatableFamilies.map(({ id }) => id)).toEqual([
      "mushroom",
      "flora",
      "tree",
    ]);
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

  it("builds each birth card on the birth shape of its family", () => {
    for (const shapeId of ["ring", "cross"] as const) {
      const card = floraBirthCard(shapeId);
      expect(positions(card.pattern.getCells())).toEqual(
        layoutBirthShape(shapeId).parents,
      );
      expect(card.rulesText).toContain(BIRTH_SHAPES[shapeId].parentsText);
      expect(card.id).toBe("flora:flora-birth");
    }

    // Les autres familles ne sont pas touchées.
    expect(
      positions(
        catalogWithFloraShape("cross")
          .getCard("tree:tree-birth")!
          .pattern.getCells(),
      ),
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
      seedRangeIdOf("tree:start"),
      "blind-seeding",
    ]);
    expect(catalog.getCardsForFamily("tree").map(({ id }) => id)).toEqual([
      "tree:start",
      "tree:cell",
      "tree:five-cell-cross",
      "tree:tree-birth",
      "tree:guardian-tree",
      "tree:spore-tree",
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
          countCardPowers(definition.behaviors, definition.pattern?.cells) *
            CARD_COST.power,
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

  it("makes a birth card cost the cells of its shape", () => {
    for (const shapeId of ["ring", "cross", "diagonal"] as const) {
      expect(floraBirthCard(shapeId).staminaCost).toBe(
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
      () => new CardCatalog(essences, { selectableFamilyIds: [] }),
    ).toThrow("card catalog needs at least one selectable family");
  });

  it("declares the spawn card as a single-use fixture no player is dealt", () => {
    const catalog = new CardCatalog(createCatalogs().essences);
    const spawn = catalog.getCard("fixture:spawn")!;

    expect(spawn).toMatchObject({
      label: "Spawn",
      familyId: "fixture",
      consumable: true,
      // Le spawn de chaque joueur est posé au lancement de la partie.
      inStartingHand: false,
      staminaCost: CARD_COST.cell,
    });
    // Une cellule au centre d'une grille 3×3.
    expect(positions(spawn.pattern.getCells())).toEqual([{ x: 1, y: 1 }]);
    expect(spawn.pattern.getBounds()).toEqual({ width: 3, height: 3 });
    expect(spawn.behaviors.map(({ behaviorId }) => behaviorId)).toEqual([
      seedRangeIdOf(spawn.id),
      "blind-seeding",
    ]);

    // Cartes données au départ ; seule la Spawn est à usage unique.
    expect(
      catalog.cards.filter((card) => card.inStartingHand).map(({ id }) => id),
    ).toEqual([
      "mushroom:mushroom-birth",
      "flora:flora-birth",
      "flora:toxic-bloom",
      "flora:spore-trail",
      "tree:tree-birth",
    ]);
    expect(
      catalog.cards.filter((card) => card.consumable).map(({ id }) => id),
    ).toEqual(["fixture:spawn"]);
  });

  it("declares the toxic bloom card with its powers cell by cell", () => {
    const catalog = new CardCatalog(createCatalogs().essences);
    const card = catalog.getCard("flora:toxic-bloom")!;
    const duplication = DUPLICATION_POWER.behavior.id;
    const poison = POISON_POWER.behavior.id;

    expect(card).toMatchObject({
      familyId: "flora",
      inStartingHand: true,
      consumable: false,
    });
    // Grille 3×3 : ligne du haut vide, rangée pleine, une fleur dessous.
    expect(card.pattern.getBounds()).toEqual({ width: 3, height: 3 });
    expect(
      card.pattern.getCells().map(({ x, y, essence, behaviors }) => ({
        x,
        y,
        essenceId: essence.id,
        behaviorIds: behaviors.map(({ behaviorId }) => behaviorId),
      })),
    ).toEqual([
      { x: 0, y: 1, essenceId: "flora", behaviorIds: [duplication, poison] },
      { x: 1, y: 1, essenceId: "flora", behaviorIds: [duplication, poison] },
      { x: 2, y: 1, essenceId: "flora", behaviorIds: [duplication, poison] },
      { x: 1, y: 2, essenceId: "flora", behaviorIds: [poison] },
    ]);
    // Le motif marque chaque case de la lettre de ses pouvoirs.
    const row = DUPLICATION_POWER.glyph + POISON_POWER.glyph;
    expect(card.patternAnnotations).toEqual([
      { x: 0, y: 1, label: row },
      { x: 1, y: 1, label: row },
      { x: 2, y: 1, label: row },
      { x: 1, y: 2, label: POISON_POWER.glyph },
    ]);
    // Quatre cellules et deux pouvoirs, chacun payé une fois.
    expect(card.staminaCost).toBe(4 * CARD_COST.cell + 2 * CARD_COST.power);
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
    ).toThrow("Family static is not open to card creation");
    expect(() =>
      catalog.addCard({ ...definition, id: "custom:2", familyId: "fixture" }),
    ).toThrow("Family fixture is not open to card creation");
    // Une case ne porte que l'essence type ou une essence assignable d'une
    // famille ouverte à la création.
    for (const essenceId of ["turning-mushroom", "fixture", "static"]) {
      expect(() =>
        catalog.addCard({
          ...definition,
          id: "custom:3",
          pattern: cardPattern("x=1;y=1;cells=1", essenceId),
        }),
      ).toThrow(`essence ${essenceId} is not open to card creation`);
    }
    expect(catalog.cards).toHaveLength(count + 1);
  });

  it("lets the cells of a card belong to several families and carry their own powers", () => {
    const catalog = new CardCatalog(createCatalogs().essences);
    const card = catalog.addCard({
      id: "custom:mixed",
      familyId: "mushroom",
      label: "Mixed",
      pattern: {
        width: 4,
        height: 1,
        cells: [
          { x: 0, y: 0 },
          {
            x: 1,
            y: 0,
            essenceId: "flora",
            behaviors: [POISON_POWER.behavior],
          },
          {
            x: 2,
            y: 0,
            essenceId: "flora",
            behaviors: [POISON_POWER.behavior],
          },
          { x: 3, y: 0, essenceId: "mushroom-sprout" },
        ],
      },
    });

    const cells = card.pattern.getCells();
    expect(cells.map(({ essence }) => essence.id)).toEqual([
      "mushroom",
      "flora",
      "flora",
      "mushroom-sprout",
    ]);
    expect(
      cells.map(({ behaviors }) =>
        behaviors.map(({ behaviorId }) => behaviorId),
      ),
    ).toEqual([[], [POISON_POWER.behavior.id], [POISON_POWER.behavior.id], []]);
    // L'essence type d'une autre famille est gratuite ; le pouvoir de deux
    // cases est payé une fois.
    expect(card.assignedEssences.map(({ id }) => id)).toEqual([
      "mushroom-sprout",
    ]);
    expect(card.staminaCost).toBe(
      4 * CARD_COST.cell + CARD_COST.assignedEssence + CARD_COST.power,
    );
    // Les pouvoirs des cases ne deviennent pas ceux de la carte entière.
    expect(card.behaviors).toEqual([]);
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

  it("prices a created card the same way the creator announced it", () => {
    const drafts: CustomCardDraft[] = [
      { id: "custom:plain", label: "Plain", cells: [mushroomCell(0, 0)] },
      {
        id: "custom:mixed",
        label: "Mixed",
        cells: [
          mushroomCell(0, 0),
          mushroomCell(1, 0, { essenceId: "mushroom-sprout" }),
          mushroomCell(2, 0, { familyId: "flora" }),
          mushroomCell(3, 0, {
            familyId: "flora",
            powerIds: [POISON_POWER.id, DUPLICATION_POWER.id],
          }),
          mushroomCell(0, 1, {
            familyId: "flora",
            powerIds: [POISON_POWER.id],
          }),
        ],
      },
    ];
    const catalog = new CardCatalog(createCatalogs().essences);

    for (const draft of drafts) {
      // Deux chemins de calcul, un seul prix : celui que le joueur a vu en
      // dessinant est celui que la partie lui fera payer.
      expect(catalog.addCard(createCustomCard(draft)).staminaCost).toBe(
        customCardCost(draft),
      );
    }
  });
});

function mushroomCell(
  x: number,
  y: number,
  overrides: Partial<CustomCardCellDraft> = {},
): CustomCardCellDraft {
  return { x, y, familyId: "mushroom", ...overrides };
}
