import { describe, expect, it } from "vitest";
import { ERROR_CODES } from "@/shared/contracts/errors";
import { message } from "../../Core/I18n/Message";
import { translate } from "../../Core/I18n/translate";
import { describePlayRejection } from "./presentPlayRejection";

describe("describePlayRejection", () => {
  it("names what the player can act on", () => {
    expect(describePlayRejection("NOT_ENOUGH_STAMINA")).toEqual(
      message("cards:playRejection.notEnoughStamina"),
    );
    expect(describePlayRejection("OUT_OF_SEED_RANGE")).toEqual(
      message("cards:playRejection.outOfSeedRange"),
    );
  });

  it("has a sentence for every refusal the server can answer", () => {
    for (const code of ERROR_CODES) {
      expect(translate(describePlayRejection(code))).toMatch(/\w/);
    }
  });
});
