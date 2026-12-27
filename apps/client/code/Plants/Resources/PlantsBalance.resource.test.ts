import { describe, expect, it } from "vitest";
import {
  BIRTH_FAMILY_IDS,
  DEFAULT_FAMILY_BIRTH_SHAPE,
} from "@/shared/content/birthShapes";
import { DEFAULT_FAMILY_GROWTH_CYCLES } from "@/shared/content/growth";
import {
  PlantsBalance,
  type PlantsBalanceConfig,
} from "./PlantsBalance.resource";

describe("PlantsBalance", () => {
  it("starts every family on its default birth shape", () => {
    const balance = new PlantsBalance();
    for (const familyId of BIRTH_FAMILY_IDS) {
      expect(balance.getBirthShape(familyId)).toBe(
        DEFAULT_FAMILY_BIRTH_SHAPE[familyId],
      );
    }
    // Un arbre ne suit aucune forme : il fait des rejetons.
    expect(balance.getBirthShape("tree")).toBeUndefined();
    expect(balance.getBirthShape("static")).toBeUndefined();
  });

  it("accepts birth shapes chosen at launch, family by family", () => {
    const balance = new PlantsBalance({ birthShapes: { mushroom: "ring" } });
    expect(balance.getBirthShape("mushroom")).toBe("ring");
    expect(balance.getBirthShape("flora")).toBe(
      DEFAULT_FAMILY_BIRTH_SHAPE.flora,
    );
  });

  it("starts every family on its default growth duration", () => {
    const balance = new PlantsBalance();
    for (const [familyId, cycles] of Object.entries(
      DEFAULT_FAMILY_GROWTH_CYCLES,
    )) {
      expect(balance.getGrowthCycles(familyId)).toBe(cycles);
    }
    // Une famille sans durée de pousse est adulte dès son apparition.
    expect(balance.getGrowthCycles("game-of-life")).toBe(0);
  });

  it("accepts growth durations chosen at launch, family by family", () => {
    const balance = new PlantsBalance({
      growthCycles: { mushroom: 12, "game-of-life": 2 },
    });
    expect(balance.getGrowthCycles("mushroom")).toBe(12);
    expect(balance.getGrowthCycles("game-of-life")).toBe(2);
    expect(balance.getGrowthCycles("tree")).toBe(
      DEFAULT_FAMILY_GROWTH_CYCLES.tree,
    );
  });

  it("rejects invalid growth durations", () => {
    for (const cycles of [-1, 1.5, Number.NaN]) {
      expect(
        () => new PlantsBalance({ growthCycles: { tree: cycles } }),
      ).toThrow(RangeError);
    }
  });

  it("rejects unknown families and shapes", () => {
    expect(
      () =>
        new PlantsBalance({
          birthShapes: {
            flora: "spiral",
          } as unknown as PlantsBalanceConfig["birthShapes"],
        }),
    ).toThrow(RangeError);
    expect(
      () =>
        new PlantsBalance({
          birthShapes: {
            static: "cross",
          } as PlantsBalanceConfig["birthShapes"],
        }),
    ).toThrow(RangeError);
  });
});
