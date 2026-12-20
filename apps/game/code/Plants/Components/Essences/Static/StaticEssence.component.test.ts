import { afterEach, describe, expect, it } from "vitest";
import { GameCycleComponent } from "../../../../Core/Components/GameCycle.component";
import { packIndex } from "../../../../Map/Types/Grid.type";
import { GameOfLifeEssence } from "../GameOfLife/GameOfLifeEssence.component";
import { DEFAULT_STATIC_COLOR, StaticEssence } from "./StaticEssence.component";
import { MapComponent } from "../../../../Map/Components/Map.component";
import { Placeable } from "../../../../Cards/Model/Placeable";
import { createPattern } from "@/shared/cards/CardPattern.catalog";
import { placeTestCells } from "../../../../Map/testFixtures";

const gameCycle = new GameCycleComponent();

describe("StaticEssence", () => {
  const essence = new StaticEssence();
  const bounds = { width: 5, height: 5 };

  afterEach(() => {
    gameCycle.reset();
  });

  it("uses the default orange color", () => {
    expect(essence.color).toBe(DEFAULT_STATIC_COLOR);
  });

  it("keeps cells unchanged across evolution steps", () => {
    const aliveIndices = new Set([packIndex(2, 2, bounds.width)]);
    const input = {
      bounds,
      aliveIndices,
      essenceIndices: aliveIndices,
      currentCycle: 1,
      globalLivingIndices: aliveIndices,
    };

    const first = essence.evolve(input);
    const second = essence.evolve({
      ...input,
      aliveIndices: new Set(first.aliveIndices),
      essenceIndices: new Set(first.aliveIndices),
    });

    expect(first.aliveIndices).toEqual([packIndex(2, 2, bounds.width)]);
    expect(second.aliveIndices).toEqual([packIndex(2, 2, bounds.width)]);
  });

  it("does not evolve a placed static cell while Conway cells change nearby", () => {
    const staticEssence = new StaticEssence();
    const conwayEssence = new GameOfLifeEssence();
    const model = new MapComponent(10, 10);

    const staticPlaceable = new Placeable(
      createPattern("cell"),
      staticEssence,
      1,
      1,
    );
    placeTestCells(
      model,
      staticPlaceable.getWorldCells(),
      staticPlaceable.getEssence(),
    );
    const conwayPlaceable = new Placeable(
      createPattern("blinker"),
      conwayEssence,
      5,
      1,
    );
    placeTestCells(
      model,
      conwayPlaceable.getWorldCells(),
      conwayPlaceable.getEssence(),
    );

    const cycle = gameCycle.advance();
    model.step(cycle, {
      cycle,
      season: "Spring",
      windStrength: 12,
      degrees: 20,
    });

    expect(model.getTile(1, 1)?.isAlive()).toBe(true);
    expect(model.getTile(1, 1)?.getEssence()).toBe(staticEssence);
    expect(
      model.getLivingCells().filter((t) => t.getEssence() === conwayEssence),
    ).toHaveLength(3);
  });
});
