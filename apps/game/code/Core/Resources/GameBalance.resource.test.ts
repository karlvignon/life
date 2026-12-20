import { describe, expect, it } from "vitest";
import {
  BIRTH_FAMILY_IDS,
  DEFAULT_FAMILY_BIRTH_SHAPE,
} from "@/shared/contracts/BirthShape";
import { DEFAULT_FAMILY_GROWTH_CYCLES } from "@/shared/contracts/Growth";
import {
  DEFAULT_STAMINA_RECOVERY_PER_SECOND,
  GameBalance,
  type GameDataConfig,
} from "./GameBalance.resource";

describe("GameBalance", () => {
  it("provides the default stamina recovery rate", () => {
    expect(new GameBalance().staminaRecoveryPerSecond).toBe(
      DEFAULT_STAMINA_RECOVERY_PER_SECOND,
    );
  });

  it("accepts a custom stamina recovery rate", () => {
    expect(
      new GameBalance({ staminaRecoveryPerSecond: 2.5 })
        .staminaRecoveryPerSecond,
    ).toBe(2.5);
  });

  it("rejects invalid stamina recovery rates", () => {
    expect(() => new GameBalance({ staminaRecoveryPerSecond: -1 })).toThrow(
      RangeError,
    );
    expect(
      () => new GameBalance({ staminaRecoveryPerSecond: Number.NaN }),
    ).toThrow(RangeError);
  });

  it("starts every family on its default birth shape", () => {
    const balance = new GameBalance();
    for (const familyId of BIRTH_FAMILY_IDS) {
      expect(balance.getBirthShape(familyId)).toBe(
        DEFAULT_FAMILY_BIRTH_SHAPE[familyId],
      );
    }
    expect(balance.getBirthShape("static")).toBeUndefined();
    expect(balance.birthShapeRevision).toBe(0);
  });

  it("accepts birth shapes chosen at launch, family by family", () => {
    const balance = new GameBalance({ birthShapes: { mushroom: "ring" } });
    expect(balance.getBirthShape("mushroom")).toBe("ring");
    expect(balance.getBirthShape("tree")).toBe(DEFAULT_FAMILY_BIRTH_SHAPE.tree);
  });

  it("changes a birth shape and signals it through its revision", () => {
    const balance = new GameBalance({ birthShapes: { tree: "diagonal" } });
    balance.setBirthShape("tree", "cross");
    expect(balance.getBirthShape("tree")).toBe("cross");
    expect(balance.birthShapeRevision).toBe(1);

    // Rechoisir la forme courante ne signale aucun changement.
    balance.setBirthShape("tree", "cross");
    expect(balance.birthShapeRevision).toBe(1);
  });

  it("starts every family on its default growth duration", () => {
    const balance = new GameBalance();
    for (const [familyId, cycles] of Object.entries(
      DEFAULT_FAMILY_GROWTH_CYCLES,
    )) {
      expect(balance.getGrowthCycles(familyId)).toBe(cycles);
    }
    // Une famille sans durée de pousse est adulte dès son apparition.
    expect(balance.getGrowthCycles("game-of-life")).toBe(0);
  });

  it("accepts growth durations chosen at launch, family by family", () => {
    const balance = new GameBalance({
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
      expect(() => new GameBalance({ growthCycles: { tree: cycles } })).toThrow(
        RangeError,
      );
    }
  });

  it("rejects unknown families and shapes", () => {
    const balance = new GameBalance();
    expect(() => balance.setBirthShape("static", "cross")).toThrow(RangeError);
    expect(() => balance.setBirthShape("tree", "spiral")).toThrow(RangeError);
    expect(balance.birthShapeRevision).toBe(0);
    expect(
      () =>
        new GameBalance({
          birthShapes: {
            tree: "spiral",
          } as unknown as GameDataConfig["birthShapes"],
        }),
    ).toThrow(RangeError);
    expect(
      () =>
        new GameBalance({
          birthShapes: { static: "cross" } as GameDataConfig["birthShapes"],
        }),
    ).toThrow(RangeError);
  });
});
