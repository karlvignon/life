import { describe, expect, it } from "vitest";
import { MapComponent } from "../../../Map/Components/Map.component";
import { Placeable } from "../../Model/Placeable";
import { FloraEssence } from "../../../Plants/Components/Essences/Flora/FloraEssence.component";
import { createPattern } from "../../../../../shared/cards/CardPattern.catalog";
import { placeTestCells } from "../../../Map/testFixtures";

describe("encoded pattern integration", () => {
  it("places the flora ring whose empty center births next cycle", () => {
    const model = new MapComponent(7, 7);
    const essence = new FloraEssence();
    const pattern = createPattern("flora-birth");
    const placeable = new Placeable(pattern, essence, 2, 2);

    placeTestCells(model, placeable.getWorldCells(), essence);
    expect(model.getTile(3, 3)?.isAlive()).toBe(false);

    model.step(1, {
      cycle: 1,
      season: "Spring",
      windStrength: 0,
      degrees: 20,
    });

    expect(model.getTile(3, 3)?.getEssence()).toBe(essence);
  });
});
