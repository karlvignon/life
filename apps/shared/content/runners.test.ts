import { describe, expect, it } from "vitest";
import { toBehaviorInstance } from "./behaviorInstances";
import {
  validateBehaviorDefinition,
  type BehaviorDefinition,
  type BehaviorInstance,
  type RunnerCourse,
} from "./behaviors";
import { SPROUT_2_RUNNER } from "./cards/EssenceBehaviors";
import { isRunnerReady, runnerBuffer, runnerOf } from "./runners";

const REQUIRED = SPROUT_2_RUNNER.bufferCycles;
const HEAD = toBehaviorInstance(SPROUT_2_RUNNER);
const TRAIL: BehaviorInstance = {
  behaviorId: HEAD.behaviorId,
  inheritanceRemaining: HEAD.inheritanceRemaining,
};
const OTHER: BehaviorInstance = {
  behaviorId: "other",
  inheritanceRemaining: 0,
};
const definitionOf = (id: string): BehaviorDefinition | undefined =>
  id === SPROUT_2_RUNNER.id ? SPROUT_2_RUNNER : undefined;

describe("the run a cell is the head of", () => {
  it("is read from the state it carries, with the course it follows", () => {
    const course: RunnerCourse = {
      origin: 12,
      heading: { x: 2, y: -1 },
      step: 3,
      revision: 5,
    };
    const following: BehaviorInstance = {
      ...HEAD,
      state: { kind: "runner", course },
    };

    expect(runnerOf([OTHER, HEAD], definitionOf)).toEqual({
      instance: HEAD,
      definition: SPROUT_2_RUNNER,
      course: undefined,
    });
    expect(runnerOf([following], definitionOf)?.course).toEqual(course);
  });

  it("is none for a trail, a cell without the behavior, or an unknown behavior", () => {
    expect(runnerOf([OTHER, TRAIL], definitionOf)).toBe(undefined);
    expect(runnerOf([OTHER], definitionOf)).toBe(undefined);
    expect(runnerOf([], definitionOf)).toBe(undefined);
    expect(runnerOf([HEAD], () => undefined)).toBe(undefined);
  });
});

describe("the buffer of a head", () => {
  it("fills by one each cycle since its birth, and is ready once full", () => {
    const born = 30;

    for (let waited = 0; waited <= REQUIRED; waited++) {
      const buffer = runnerBuffer([HEAD], definitionOf, born, born + waited)!;

      expect(buffer).toEqual({ waited, required: REQUIRED });
      expect(isRunnerReady(buffer)).toBe(waited === REQUIRED);
    }
  });

  it("stays full, and ready, however long the head has to wait", () => {
    const buffer = runnerBuffer([HEAD], definitionOf, 0, REQUIRED + 50)!;

    expect(buffer).toEqual({ waited: REQUIRED, required: REQUIRED });
    expect(isRunnerReady(buffer)).toBe(true);
  });

  it("is none for a cell that is the head of no run", () => {
    expect(runnerBuffer([TRAIL], definitionOf, 0, 100)).toBe(null);
    expect(runnerBuffer([OTHER], definitionOf, 0, 100)).toBe(null);
  });
});

describe("a waypoint runner definition", () => {
  it("is valid as the content declares it", () => {
    expect(() => validateBehaviorDefinition(SPROUT_2_RUNNER)).not.toThrow();
  });

  it.each([0, -1, 1.5, NaN, Infinity])(
    "rejects a buffer of %s cycles",
    (bufferCycles) => {
      expect(() =>
        validateBehaviorDefinition({ ...SPROUT_2_RUNNER, bufferCycles }),
      ).toThrow(RangeError);
    },
  );
});
