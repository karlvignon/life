import { describe, expect, it } from "vitest";
import { lifeIdOf, lifeSequenceOf } from "./lives";

describe("life ids", () => {
  it.each([1, 2, 40_000, Number.MAX_SAFE_INTEGER])(
    "names the life of rank %i and reads the rank back",
    (sequence) => {
      expect(lifeSequenceOf(lifeIdOf(sequence))).toBe(sequence);
    },
  );

  it("names the first life life:1", () => {
    expect(lifeIdOf(1)).toBe("life:1");
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "has no life of rank %j",
    (sequence) => {
      expect(() => lifeIdOf(sequence)).toThrow(RangeError);
    },
  );

  it.each([
    "",
    "life:",
    "life:0",
    "life:-3",
    "life:1.5",
    "life:x",
    "cell:4",
    "4",
  ])("reads no rank in %j", (lifeId) => {
    expect(() => lifeSequenceOf(lifeId)).toThrow(RangeError);
  });
});
