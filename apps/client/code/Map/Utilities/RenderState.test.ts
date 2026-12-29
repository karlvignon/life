import { describe, expect, it } from "vitest";
import { DEAD_CELL_COLOR } from "../Types/Render.type";
import {
  deadCellVisualState,
  livingCellVisualState,
  mergeRenderDeltas,
  type CellVisualIdentity,
} from "./RenderState";

const ESSENCE_COLOR = 0x16a34a;
const TEAM_COLOR = 0xef4444;

describe("livingCellVisualState", () => {
  it("is a plant of no team, of the colour it is filled with, when nothing else is said", () => {
    expect(livingCellVisualState(2, 3, ESSENCE_COLOR)).toMatchObject({
      x: 2,
      y: 3,
      alive: true,
      fillColor: ESSENCE_COLOR,
      kind: "plant",
      essenceColor: ESSENCE_COLOR,
      familyId: null,
      teamColor: null,
    });
  });

  it("says the family of the cell when it is told", () => {
    const cell = livingCellVisualState(2, 3, ESSENCE_COLOR, 1, 1, null, {
      kind: "plant",
      essenceColor: ESSENCE_COLOR,
      teamColor: null,
      familyId: "tree",
    });

    expect(cell.familyId).toBe("tree");
  });

  it("says what the cell is, and keeps its essence colour apart from its fill", () => {
    const identity: CellVisualIdentity = {
      kind: "sacred-tree",
      essenceColor: ESSENCE_COLOR,
      teamColor: TEAM_COLOR,
    };

    // Une cellule adverse : remplie de la couleur de son équipe.
    const cell = livingCellVisualState(
      2,
      3,
      TEAM_COLOR,
      0.5,
      1,
      ESSENCE_COLOR,
      identity,
    );

    expect(cell).toMatchObject({ fillColor: TEAM_COLOR, ...identity });
  });
});

describe("deadCellVisualState", () => {
  it("is an empty tile: no life, no team, nothing of a fixture", () => {
    expect(deadCellVisualState(4, 1)).toEqual({
      x: 4,
      y: 1,
      alive: false,
      fillColor: DEAD_CELL_COLOR,
      coreColor: null,
      lifeRatio: 0,
      growthRatio: 1,
      nextGrowthRatio: 1,
      kind: "plant",
      essenceColor: DEAD_CELL_COLOR,
      familyId: null,
      teamColor: null,
      behaviorDisplays: [],
    });
  });
});

describe("mergeRenderDeltas", () => {
  it("keeps, for a tile changed twice, what it has become", () => {
    const plant = livingCellVisualState(1, 1, ESSENCE_COLOR);
    const fixture = livingCellVisualState(1, 1, TEAM_COLOR, 1, 1, null, {
      kind: "spawn",
      essenceColor: ESSENCE_COLOR,
      teamColor: TEAM_COLOR,
    });
    const elsewhere = livingCellVisualState(5, 5, ESSENCE_COLOR);

    const merged = mergeRenderDeltas(
      { revision: 1, changedCells: [plant, elsewhere] },
      { revision: 2, changedCells: [fixture] },
    );

    expect(merged.revision).toBe(2);
    expect(merged.changedCells).toHaveLength(2);
    expect(merged.changedCells).toContain(fixture);
    expect(merged.changedCells).toContain(elsewhere);
  });
});
