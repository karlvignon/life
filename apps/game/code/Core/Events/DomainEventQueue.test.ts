import { describe, expect, it } from "vitest";
import { DomainEventQueue } from "./DomainEventQueue";

interface TestEvents {
  first: { value: number };
  second: string;
}

describe("DomainEventQueue", () => {
  it("dispatches events in deterministic FIFO order", () => {
    const queue = new DomainEventQueue<TestEvents>();
    const received: string[] = [];
    queue.on("first", ({ value }) => received.push(`first:${value}`));
    queue.on("second", (value) => received.push(`second:${value}`));

    queue.emit("second", "a");
    queue.emit("first", { value: 2 });
    const events = queue.flush();

    expect(received).toEqual(["second:a", "first:2"]);
    expect(events.map(({ sequence }) => sequence)).toEqual([1, 2]);
    expect(queue.size).toBe(0);
  });

  it("separates simulation, UI and debug channels", () => {
    const queue = new DomainEventQueue<TestEvents>();
    queue.emit("first", { value: 1 }, "simulation");
    queue.emit("second", "ui", "ui");

    expect(queue.drain("simulation").map(({ type }) => type)).toEqual([
      "first",
    ]);
    expect(queue.drain().map(({ type }) => type)).toEqual(["second"]);
  });

  it("defers events emitted by handlers until the next flush", () => {
    const queue = new DomainEventQueue<TestEvents>();
    queue.on("first", () => queue.emit("second", "later"));
    queue.emit("first", { value: 1 });

    expect(queue.flush().map(({ type }) => type)).toEqual(["first"]);
    expect(queue.flush().map(({ type }) => type)).toEqual(["second"]);
  });
});
