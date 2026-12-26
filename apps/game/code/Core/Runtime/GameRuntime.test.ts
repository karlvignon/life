import { describe, expect, it } from "vitest";
import { GameRuntime } from "./GameRuntime";

describe("GameRuntime", () => {
  it("destroys subscriptions and resources once, in reverse order", () => {
    const runtime = new GameRuntime();
    const calls: string[] = [];
    runtime.addDisposable(() => calls.push("first"));
    runtime.addDisposable(() => calls.push("second"));

    runtime.destroy();
    runtime.destroy();

    expect(calls).toEqual(["second", "first"]);
    expect(() => runtime.tick(1)).toThrow(/destroyed/);
  });
});
