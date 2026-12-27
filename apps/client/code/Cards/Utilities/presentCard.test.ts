import { describe, expect, it } from "vitest";
import { POISON_POWER } from "@/shared/content/cards/CardPower";
import { createCustomCard } from "@/shared/content/cards/CustomCard";
import { POISON_FLORA_CARD } from "@/shared/content/cards/Flora/poison-flora.card";
import { HIGH_LIFE_CELL_CARD } from "@/shared/content/cards/HighLife/cell.card";
import { contentMessage, literal } from "../../Core/I18n/Message";
import { translate } from "../../Core/I18n/translate";
import { createEssenceCatalog } from "../../Plants/main";
import { CardCatalog } from "../Resources/CardCatalog.resource";
import { transformToCardViewData } from "./presentCard";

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

  it("names the essences a card assigns to its cells", () => {
    const card = catalog.addCard(
      createCustomCard({
        id: "custom:assigned",
        label: "Custom 2",
        cells: [
          { x: 0, y: 0, familyId: "mushroom", essenceId: "mushroom-sprout" },
        ],
      }),
    );

    expect(transformToCardViewData(card).assignedEssenceNames).toEqual([
      contentMessage("essences.mushroom-sprout.name", card.essence.name),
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
