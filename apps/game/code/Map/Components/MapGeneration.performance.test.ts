import { describe, expect, it } from "vitest";
import { GameOfLifeEssence } from "../../Plants/Components/Essences/GameOfLife/GameOfLifeEssence.component";
import { MapComponent } from "./Map.component";
import { Placeable } from "../../Cards/Model/Placeable";
import { createPattern } from "@/shared/cards/CardPattern.catalog";
import { placeTestCells } from "../testFixtures";

const CASES = [
  { label: "small", width: 20, height: 12 },
  { label: "medium", width: 60, height: 34 },
  { label: "large", width: 120, height: 67 },
] as const;

describe("map generation measurements", () => {
  for (const testCase of CASES) {
    it(`measures a ${testCase.label} map generation`, () => {
      const map = new MapComponent(testCase.width, testCase.height);
      const placeable = Placeable.centerOnGrid(
        createPattern("blinker"),
        new GameOfLifeEssence(),
        testCase.width,
        testCase.height,
      );
      placeTestCells(map, placeable.getWorldCells(), placeable.getEssence());

      for (let cycle = 1; cycle <= 10; cycle++) {
        map.step(cycle, {
          cycle,
          season: "Spring",
          windStrength: 12,
          degrees: 20,
        });
      }

      const durations: number[] = [];
      for (let cycle = 11; cycle <= 40; cycle++) {
        const startedAt = performance.now();
        map.step(cycle, {
          cycle,
          season: "Spring",
          windStrength: 12,
          degrees: 20,
        });
        durations.push(performance.now() - startedAt);
      }

      const meanMs =
        durations.reduce((sum, value) => sum + value, 0) / durations.length;
      const maxMs = Math.max(...durations);
      console.info(
        `[map-generation] ${testCase.label} ${testCase.width}x${testCase.height}: mean=${meanMs.toFixed(3)}ms max=${maxMs.toFixed(3)}ms`,
      );

      expect(meanMs).toBeGreaterThanOrEqual(0);
      expect(maxMs).toBeLessThan(1_000);
    });
  }
});
