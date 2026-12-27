import { describe, expect, it } from "vitest";
import { cardPowersOf } from "@/shared/content/cards/CardPower";
import { cardCopyId } from "@/shared/content/cards/CardCopy";
import { LOOT_CARDS } from "@/shared/content/cards/Loot/loot.cards";
import { DEFAULT_GRID_KIND } from "@/shared/content/map/mapGrid";
import { createEssenceCatalog } from "../../Plants/main";
import { CardCatalog } from "../Resources/CardCatalog.resource";
import { presentBehaviorCards } from "./presentBehaviorCards";
import { describeFamilyLabel } from "./presentCard";

describe("presentBehaviorCards", () => {
  const { cards } = new CardCatalog(createEssenceCatalog());

  it("lists every power of the game once, with its families", () => {
    expect(
      presentBehaviorCards(cards).map(({ power, familyLabels }) => ({
        id: power.id,
        familyLabels,
      })),
    ).toEqual(
      cardPowersOf(DEFAULT_GRID_KIND).map(({ id, familyIds }) => ({
        id,
        familyLabels: familyIds.map(describeFamilyLabel),
      })),
    );
  });

  it("lists the models alone, whatever copies the game has dealt", () => {
    const [model] = LOOT_CARDS;
    const catalog = new CardCatalog(createEssenceCatalog());
    const before = presentBehaviorCards(catalog.cards);
    expect(
      catalog.getCard(
        cardCopyId({ modelId: model!.id, capacity: 2, number: 1 }),
      ),
    ).toBeDefined();

    expect(presentBehaviorCards(catalog.cards)).toEqual(before);
  });
});
