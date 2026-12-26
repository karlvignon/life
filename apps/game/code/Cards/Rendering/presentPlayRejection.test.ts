import { describe, expect, it } from "vitest";
import { ERROR_CODES } from "@/server/src/contracts/errors";
import { describePlayRejection } from "./presentPlayRejection";

describe("describePlayRejection", () => {
  it("names what the player can act on", () => {
    expect(describePlayRejection("NOT_ENOUGH_STAMINA")).toBe(
      "Pas assez de stamina",
    );
    expect(describePlayRejection("OUT_OF_SEED_RANGE")).toBe(
      "Hors de portée de semis",
    );
  });

  it("has a sentence for every refusal the server can answer", () => {
    for (const code of ERROR_CODES) {
      expect(describePlayRejection(code).trim()).not.toBe("");
    }
  });
});
