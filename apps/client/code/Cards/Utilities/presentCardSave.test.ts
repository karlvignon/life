import { describe, expect, it } from "vitest";
import type { CardSaveResult } from "@/shared/contracts/events";
import { translate } from "../../Core/I18n/translate";
import { describeCardSave } from "./presentCardSave";

describe("describeCardSave", () => {
  it("tells a saved card from one the collection did not keep", () => {
    expect(describeCardSave("saved").success).toBe(true);
    expect(describeCardSave("full").success).toBe(false);
    expect(describeCardSave("unavailable").success).toBe(false);
  });

  it("has its own sentence for each result", () => {
    const results: CardSaveResult[] = ["saved", "full", "unavailable"];
    const notices = results.map((result) => describeCardSave(result).text);

    expect(notices).toEqual([
      { key: "cards:save.saved" },
      { key: "cards:save.full" },
      { key: "cards:save.unavailable" },
    ]);
    const texts = notices.map(translate);
    expect(new Set(texts).size).toBe(results.length);
    for (const text of texts) expect(text).toMatch(/\w/);
  });
});
