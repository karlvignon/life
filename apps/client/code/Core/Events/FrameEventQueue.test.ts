import { describe, expect, it } from "vitest";
import { FrameEventQueue } from "./FrameEventQueue";

type TestEvents = {
  "card:select": { cardId: string };
  "map:clear": void;
};

describe("FrameEventQueue", () => {
  it("keeps events per type in emission order until cleared", () => {
    const queue = new FrameEventQueue<TestEvents>();
    queue.emit("card:select", { cardId: "a" });
    queue.emit("map:clear", undefined);
    queue.emit("card:select", { cardId: "b" });

    expect(queue.read("card:select")).toEqual([
      { cardId: "a" },
      { cardId: "b" },
    ]);
    expect(queue.read("map:clear")).toHaveLength(1);
    expect(queue.size).toBe(3);
  });

  it("can be read several times: reading does not consume", () => {
    const queue = new FrameEventQueue<TestEvents>();
    queue.emit("card:select", { cardId: "a" });

    expect(queue.read("card:select")).toHaveLength(1);
    expect(queue.read("card:select")).toHaveLength(1);
  });

  it("returns an empty list for a type nobody emitted", () => {
    const queue = new FrameEventQueue<TestEvents>();
    expect(queue.read("map:clear")).toEqual([]);
    expect(queue.size).toBe(0);
  });

  it("drops every pending event on clear", () => {
    const queue = new FrameEventQueue<TestEvents>();
    queue.emit("card:select", { cardId: "a" });
    queue.emit("map:clear", undefined);
    queue.clear();

    expect(queue.read("card:select")).toEqual([]);
    expect(queue.read("map:clear")).toEqual([]);
    expect(queue.size).toBe(0);
  });
});
