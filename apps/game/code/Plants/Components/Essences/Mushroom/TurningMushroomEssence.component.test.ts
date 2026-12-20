import { describe, expect, it } from "vitest";
import { MapComponent } from "../../../../Map/Components/Map.component";
import {
  TURNING_MUSHROOM_BIRTH_SEQUENCE,
  TurningMushroomEssence,
  createTurningMushroomSequenceBehavior,
} from "./TurningMushroomEssence.component";
import { MUSHROOM_BIRTH_PATTERN } from "./MushroomEssence.component";
import { TEST_PROVENANCE } from "../../../../Map/testFixtures";

const WEATHER = Object.freeze({
  cycle: 1,
  season: "Spring" as const,
  windStrength: 0,
  degrees: 25,
});

describe("TurningMushroomEssence", () => {
  it("uses the Mushroom family and its default turning sequence", () => {
    const essence = new TurningMushroomEssence();

    expect(essence.id).toBe("turning-mushroom");
    expect(essence.evolutionFamilyId).toBe("mushroom");
    expect(essence.evolutionPriority).toBe(1);
    expect(essence.getBirthSequence()).toEqual([
      { x: 0, y: 1 },
      { x: 0, y: 1 },
      { x: 1, y: 0 },
      { x: 1, y: 0 },
    ]);
    expect(essence.getBirthSequence()).toBe(TURNING_MUSHROOM_BIRTH_SEQUENCE);
  });

  it("follows the relative sequence from the last birth and then wraps", () => {
    const essence = new TurningMushroomEssence();
    const model = new MapComponent(8, 8);
    model.setCellAlive(2, 1, essence, TEST_PROVENANCE, [
      createTurningMushroomSequenceBehavior(),
    ]);

    for (let cycle = 1; cycle <= 5; cycle++) {
      model.step(cycle, { ...WEATHER, cycle });
    }

    for (const { x, y } of [
      { x: 2, y: 1 },
      { x: 2, y: 2 },
      { x: 2, y: 3 },
      { x: 3, y: 3 },
      { x: 4, y: 3 },
      { x: 4, y: 4 },
    ]) {
      expect(model.getTile(x, y)?.getEssence()).toBe(essence);
    }
    expect(model.getLivingCount()).toBe(6);
  });

  it("keeps the parent Mushroom cross birth", () => {
    const essence = new TurningMushroomEssence();
    const model = new MapComponent(5, 5);
    const birthTarget = { x: 2, y: 2 };

    for (const offset of MUSHROOM_BIRTH_PATTERN) {
      model.setCellAlive(
        birthTarget.x + offset.x,
        birthTarget.y + offset.y,
        essence,
        TEST_PROVENANCE,
      );
    }

    model.step(1, WEATHER);

    expect(model.getTile(birthTarget.x, birthTarget.y)?.getEssence()).toBe(
      essence,
    );
  });
});
