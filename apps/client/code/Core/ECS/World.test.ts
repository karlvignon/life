import { describe, expect, it } from "vitest";
import { defineComponent, defineResource } from "./ComponentType";
import { entityIdToNumber } from "./EntityId";
import { World } from "./World";

interface Position {
  x: number;
  y: number;
}

const PositionType = defineComponent<Position>("position");
const VelocityType = defineComponent<{ dx: number; dy: number }>("velocity");
const LabelType = defineComponent<string>("label");
const ClockResource = defineResource<{ cycle: number }>("clock");

describe("World", () => {
  it("owns monotonic opaque entities and cleans every component on destroy", () => {
    const world = new World();
    const first = world.createEntity();
    const second = world.createEntity();
    world.addComponent(first, PositionType, { x: 1, y: 2 });
    world.addComponent(first, LabelType, "first");

    expect(entityIdToNumber(second)).toBeGreaterThan(entityIdToNumber(first));
    expect(world.destroyEntity(first)).toBe(true);
    expect(world.entities.exists(first)).toBe(false);
    expect(world.hasComponent(first, PositionType)).toBe(false);
    expect(world.hasComponent(first, LabelType)).toBe(false);

    const third = world.createEntity();
    expect(entityIdToNumber(third)).toBeGreaterThan(entityIdToNumber(second));
  });

  it("adds, replaces and removes components", () => {
    const world = new World();
    const entity = world.createEntity();
    world.addComponent(entity, PositionType, { x: 1, y: 2 });
    world.addComponent(entity, PositionType, { x: 3, y: 4 });

    expect(world.requireComponent(entity, PositionType)).toEqual({
      x: 3,
      y: 4,
    });
    expect(world.removeComponent(entity, PositionType)).toBe(true);
    expect(world.getComponent(entity, PositionType)).toBeUndefined();
  });

  it("intersects sparse stores in deterministic entity order", () => {
    const world = new World();
    const first = world.createEntity();
    const second = world.createEntity();
    world.addComponent(first, PositionType, { x: 1, y: 2 });
    world.addComponent(second, PositionType, { x: 3, y: 4 });
    world.addComponent(second, VelocityType, { dx: 5, dy: 6 });

    expect([...world.query(PositionType, VelocityType)]).toEqual([
      [second, { x: 3, y: 4 }, { dx: 5, dy: 6 }],
    ]);
  });

  it("allows data updates but rejects structural mutation during iteration", () => {
    const world = new World();
    const entity = world.createEntity();
    world.addComponent(entity, PositionType, { x: 1, y: 2 });

    for (const [current, position] of world.query(PositionType)) {
      position.x = 10;
      world.addComponent(current, PositionType, { x: 20, y: 2 });
      expect(() => world.addComponent(current, LabelType, "new")).toThrow(
        /CommandBuffer/,
      );
      expect(() => world.destroyEntity(current)).toThrow(/CommandBuffer/);
    }

    expect(world.requireComponent(entity, PositionType).x).toBe(20);
  });

  it("stores unique typed resources", () => {
    const world = new World();
    world.resources.add(ClockResource, { cycle: 0 });
    expect(world.resources.get(ClockResource)).toEqual({ cycle: 0 });
    expect(() => world.resources.add(ClockResource, { cycle: 1 })).toThrow(
      /already registered/,
    );
    world.resources.set(ClockResource, { cycle: 2 });
    expect(world.resources.get(ClockResource).cycle).toBe(2);
  });
});
