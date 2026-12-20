import { describe, expect, it } from "vitest";
import { BehaviorInheritanceScore } from "./TileBehavior.component";
import {
  RelativeBirthSequence,
  freezeBirthSequence,
} from "./RelativeBirthSequence.component";

const TURN_SEQUENCE = [
  { x: 0, y: 1 },
  { x: 0, y: 1 },
  { x: 1, y: 0 },
  { x: 1, y: 0 },
];

describe("RelativeBirthSequence", () => {
  it("advances and wraps its cursor when inherited infinitely", () => {
    const root = new RelativeBirthSequence(TURN_SEQUENCE);
    const firstChild = root.inherit();
    const secondChild = firstChild?.inherit();
    const thirdChild = secondChild?.inherit();
    const fourthChild = thirdChild?.inherit();

    expect(root.cursor).toBe(0);
    expect(root.getCurrentOffset()).toEqual({ x: 0, y: 1 });
    expect(firstChild?.cursor).toBe(1);
    expect(secondChild?.cursor).toBe(2);
    expect(thirdChild?.cursor).toBe(3);
    expect(fourthChild?.cursor).toBe(0);
    expect(fourthChild?.inheritableScore).toBe(
      BehaviorInheritanceScore.INFINITE,
    );
  });

  it("preserves finite inheritance score semantics", () => {
    const parent = new RelativeBirthSequence(TURN_SEQUENCE, 0, 1);
    const child = parent.inherit();

    expect(child?.cursor).toBe(1);
    expect(child?.inheritableScore).toBe(BehaviorInheritanceScore.NONE);
    expect(child?.inherit()).toBeNull();
  });

  it("copies, freezes and accepts repeated offsets", () => {
    const mutableSequence = [...TURN_SEQUENCE];
    const frozen = freezeBirthSequence(mutableSequence);
    mutableSequence[0] = { x: 9, y: 9 };

    expect(frozen).toEqual(TURN_SEQUENCE);
    expect(Object.isFrozen(frozen)).toBe(true);
    expect(frozen.every((offset) => Object.isFrozen(offset))).toBe(true);
  });

  it("rejects invalid sequences and cursors", () => {
    expect(() => new RelativeBirthSequence([])).toThrow(RangeError);
    expect(() => new RelativeBirthSequence([{ x: 0, y: 0 }])).toThrow(
      RangeError,
    );
    expect(() => new RelativeBirthSequence([{ x: Number.NaN, y: 1 }])).toThrow(
      RangeError,
    );
    expect(() => new RelativeBirthSequence(TURN_SEQUENCE, -1)).toThrow(
      RangeError,
    );
    expect(
      () => new RelativeBirthSequence(TURN_SEQUENCE, TURN_SEQUENCE.length),
    ).toThrow(RangeError);
  });
});
