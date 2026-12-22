import { describe, expect, it } from "vitest";
import type { CardPlayRejection } from "../Resources/CardFacts.resource";
import { describePlayRejection } from "./presentPlayRejection";

describe("describePlayRejection", () => {
  it("names what the player can act on", () => {
    expect(describePlayRejection("insufficient-stamina")).toBe(
      "Pas assez de stamina",
    );
    expect(describePlayRejection("out-of-seed-range")).toBe(
      "Hors de portée de semis",
    );
  });

  it("has a sentence for every reason a play can be refused", () => {
    const reasons: Record<CardPlayRejection, true> = {
      "empty-placement": true,
      "duplicate-position": true,
      "out-of-bounds": true,
      "essence-conflict": true,
      "occupied-pending": true,
      "missing-player": true,
      "out-of-seed-range": true,
      "invalid-command": true,
      "unknown-player": true,
      "not-in-hand": true,
      "unknown-card": true,
      "insufficient-stamina": true,
      "invalid-placement": true,
    };

    for (const reason of Object.keys(reasons) as CardPlayRejection[]) {
      expect(describePlayRejection(reason).trim()).not.toBe("");
    }
  });
});
