import { describe, expect, it } from "vitest";
import {
  CARD_DEFINITIONS,
  ESSENCE_DEFINITIONS,
} from "@/shared/cards/Card.catalog";
import type { CardDefinition } from "@/shared/cards/Card.type";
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
    expect(card.pattern.getCells()).toEqual(layoutBirthShape("ring").parents);
    expect(card.rulesText).toContain(BIRTH_SHAPES.ring.parentsText);

    floraShape = "cross";
    expect(card.pattern.getCells()).toEqual(layoutBirthShape("cross").parents);
    expect(card.rulesText).toContain(BIRTH_SHAPES.cross.parentsText);
    expect(card.id).toBe("flora:flora-birth");

    // Les autres familles ne sont pas touchées.
    expect(catalog.getCard("tree:tree-birth")!.pattern.getCells()).toEqual(
      layoutBirthShape(DEFAULT_FAMILY_BIRTH_SHAPE.tree).parents,
    );
  });

  it("rejects a birth card for a family that follows no birth shape", () => {
    expect(
      () =>
        new CardCatalog(createCatalogs().essences, {
          definitions: [
            {
              familyId: "static",
              patternId: "static-birth",
              label: "Birth pattern",
              staminaCost: 1,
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
      staminaCost: 1,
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

  it("uses the card's own essence variant when it declares one", () => {
    const catalog = new CardCatalog(createCatalogs().essences);
    const variants = catalog.cards.filter(
      (card) => card.essence.id !== card.familyId,
    );

    expect(variants.length).toBeGreaterThan(0);
    for (const card of variants) {
      const definition = CARD_DEFINITIONS.find(
        ({ familyId, patternId }) => `${familyId}:${patternId}` === card.id,
      ) as CardDefinition;
      expect(card.essence.id).toBe(definition.essenceId);
    }
  });

  it("rejects an inconsistent catalog at startup", () => {
    const { essences } = createCatalogs();
    const card: CardDefinition = {
      familyId: "tree",
      patternId: "start",
      label: "START",
      staminaCost: 1,
    };

    expect(
      () => new CardCatalog(essences, { definitions: [card, card] }),
    ).toThrow("Duplicate card id: tree:start");
    expect(
      () =>
        new CardCatalog(essences, {
          definitions: [{ ...card, staminaCost: 0 }],
        }),
    ).toThrow("Invalid stamina cost for card: tree:start");
    expect(
      () =>
        new CardCatalog(essences, {
          definitions: [{ ...card, familyId: "unknown" }],
        }),
    ).toThrow("Unknown essence family: unknown");
    expect(
      () => new CardCatalog(essences, { selectableFamilyIds: [] }),
    ).toThrow("card catalog needs at least one selectable family");
  });
});
