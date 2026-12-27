import { describe, expect, it } from "vitest";
import {
  getCardPower,
  HEAL_POWER,
  POISON_POWER,
} from "@/shared/content/cards/CardPower";
import { cardCopyId } from "@/shared/content/cards/CardCopy";
import { LOOT_CARDS } from "@/shared/content/cards/Loot/loot.cards";
import { CardFactory } from "@/shared/content/cards/CardFactory";
import { cardPattern } from "@/shared/content/cards/CardPattern";
import { createCustomCard } from "@/shared/content/cards/CustomCard";
import { POISON_FLORA_CARD } from "@/shared/content/cards/Flora/poison-flora.card";
import { FIXTURE_SPAWN_CARD } from "@/shared/content/cards/Fixture/spawn.card";
import { HIGH_LIFE_CELL_CARD } from "@/shared/content/cards/HighLife/cell.card";
import { MUSHROOM_SPROUT_2_CARD } from "@/shared/content/cards/Mushroom/mushroom-sprout-2.card";
import {
  BIRTH_SHAPE_IDS,
  DEFAULT_FAMILY_BIRTH_SHAPE,
  layoutBirthShape,
  type BirthShapeAssignments,
} from "@/shared/content/birthShapes";
import type { GridKind } from "@/shared/content/map/grid";
import { GRID_KINDS } from "@/shared/content/map/mapGrid";
import { createMatchContent } from "@/shared/content/matchContent";
import { contentMessage, literal } from "../../Core/I18n/Message";
import { translate } from "../../Core/I18n/translate";
import { createEssenceCatalog } from "../../Plants/main";
import { CardCatalog } from "../Resources/CardCatalog.resource";
import { describeFamilyLabel, transformToCardViewData } from "./presentCard";

describe("transformToCardViewData", () => {
  const catalog = new CardCatalog(createEssenceCatalog());

  it("names the texts of a game card by the key of its content", () => {
    const card = catalog.getCard(POISON_FLORA_CARD.id)!;

    const view = transformToCardViewData(card);

    expect(view).toMatchObject({
      label: contentMessage(`cards.${card.id}.label`, card.label),
      familyLabel: contentMessage("families.flora.label", "Flora"),
      rulesText: contentMessage(`cards.${card.id}.rulesText`, card.rulesText),
      flavorText: null,
      essence: {
        name: contentMessage(
          `essences.${card.essence.id}.name`,
          card.essence.name,
        ),
      },
    });
    // Sans traduction, le texte du contenu s'affiche.
    expect(translate(view.label)).toBe(card.label);
    expect(translate(view.rulesText!)).toBe(card.rulesText);
  });

  it("shows the name of a card created by a player as it is", () => {
    const card = catalog.addCard(
      createCustomCard({
        id: "custom:marked",
        label: "Custom 1",
        cells: [{ x: 0, y: 0, familyId: "flora", powerIds: [POISON_POWER.id] }],
      }),
    );

    const view = transformToCardViewData(card);

    expect(view.label).toEqual(literal("Custom 1"));
    expect(
      view.pattern.annotations.map(({ label }) => translate(label)),
    ).toEqual([POISON_POWER.glyph]);
  });

  it("shows the powers of each cell, and each of them once in the legend", () => {
    const view = transformToCardViewData(
      new CardFactory(catalog.families, createEssenceCatalog()).create({
        id: "custom:powers",
        familyId: "flora",
        label: "Custom 3",
        patterns: {
          square: {
            ...cardPattern("x=3;y=1;cells=111"),
            annotations: [
              { x: 0, y: 0, label: "P", powerIds: [POISON_POWER.id] },
              { x: 1, y: 0, label: "P", powerIds: [POISON_POWER.id] },
              { x: 2, y: 0, label: "H", powerIds: [HEAL_POWER.id] },
            ],
          },
        },
      }),
    );
    const [poison, heal] = [POISON_POWER, HEAL_POWER].map(
      ({ id, label, behavior }) => ({
        id,
        label: contentMessage(`powers.${id}.label`, label),
        display: behavior.display,
      }),
    );

    expect(view.pattern.annotations.map(({ powers }) => powers)).toEqual([
      [poison],
      [poison],
      [heal],
    ]);
    expect(view.powerLegend).toEqual([poison, heal]);
    // Une carte sans repère n'a rien à légender.
    expect(
      transformToCardViewData(catalog.getCard(POISON_FLORA_CARD.id)!)
        .powerLegend,
    ).toEqual([]);
  });

  it("tells the power a behavior card gives, and the families that take it", () => {
    for (const { id, graft } of LOOT_CARDS) {
      const power = getCardPower(graft!.powerId)!;

      const view = transformToCardViewData(catalog.getCard(id)!);

      expect(view.graft?.power).toMatchObject({
        id: power.id,
        display: power.behavior.display,
      });
      expect(view.graft?.familyLabels).toEqual(
        power.familyIds.map(describeFamilyLabel),
      );
    }
    const plant = catalog.getCard(POISON_FLORA_CARD.id)!;
    expect(transformToCardViewData(plant).graft).toBeNull();
  });

  it("shows a copy of a behavior card as its model, but for its capacity", () => {
    const [model] = LOOT_CARDS;
    const base = transformToCardViewData(catalog.getCard(model!.id)!);
    expect(base.capacity).toBe(1);
    expect(base.graft?.range).toBe(0);
    const id = cardCopyId({ modelId: model!.id, capacity: 2, number: 7 });

    const view = transformToCardViewData(catalog.getCard(id)!);

    expect(view).toEqual({
      ...base,
      id,
      capacity: 2,
      staminaCost: base.staminaCost * 2,
      graft: { ...base.graft, range: 1 },
    });
  });

  it("shows how the plants of a card are born, as this game plays it", () => {
    const viewOf = (
      cardId: string,
      gridKind: GridKind = "square",
      birthShapes: BirthShapeAssignments = {},
    ) =>
      transformToCardViewData(
        createMatchContent({ birthShapes }, [], gridKind).cards.getCard(
          cardId,
        )!,
      );
    for (const gridKind of GRID_KINDS) {
      expect(viewOf(POISON_FLORA_CARD.id, gridKind).birthPattern).toEqual(
        layoutBirthShape(DEFAULT_FAMILY_BIRTH_SHAPE.flora, gridKind),
      );
      // La forme change au lancement : la carte la suit.
      for (const shape of BIRTH_SHAPE_IDS) {
        expect(
          viewOf(POISON_FLORA_CARD.id, gridKind, { flora: shape }).birthPattern,
        ).toEqual(layoutBirthShape(shape, gridKind));
      }
    }
    // Ni une fixture, ni une course, ni une carte behavior.
    for (const id of [
      FIXTURE_SPAWN_CARD.id,
      MUSHROOM_SPROUT_2_CARD.id,
      LOOT_CARDS[0]!.id,
    ]) {
      expect(viewOf(id).birthPattern, id).toBeNull();
    }
  });

  it("names the essences a card assigns to its cells", () => {
    const card = catalog.addCard(
      createCustomCard({
        id: "custom:assigned",
        label: "Custom 2",
        cells: [
          { x: 0, y: 0, familyId: "mushroom", essenceId: "mushroom-sprout-2" },
        ],
      }),
    );

    expect(transformToCardViewData(card).assignedEssenceNames).toEqual([
      contentMessage("essences.mushroom-sprout-2.name", card.essence.name),
    ]);
  });

  it("reads the name of a family in its identifier", () => {
    const highLife = new CardCatalog(createEssenceCatalog(), {
      selectableFamilyIds: ["high-life"],
    });
    const card = highLife.getCard(HIGH_LIFE_CELL_CARD.id)!;

    expect(transformToCardViewData(card).familyLabel).toEqual(
      contentMessage("families.high-life.label", "High Life"),
    );
  });
});
