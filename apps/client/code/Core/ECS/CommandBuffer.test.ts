import { describe, expect, it } from "vitest";
import { defineComponent } from "./ComponentType";
import { entityIdToNumber } from "./EntityId";
import { World } from "./World";

const ValueType = defineComponent<number>("value");

describe("CommandBuffer", () => {
  it("reserves stable IDs and applies commands in insertion order", () => {
    const world = new World();
    const commands = world.commands();
    const entity = commands.createEntity();
    commands.addComponent(entity, ValueType, 1);

    expect(world.entities.exists(entity)).toBe(false);
    expect(world.entities.isReserved(entity)).toBe(true);
    commands.flush();
    expect(world.entities.exists(entity)).toBe(true);
    expect(world.requireComponent(entity, ValueType)).toBe(1);

    const next = world.createEntity();
    expect(entityIdToNumber(next)).toBeGreaterThan(entityIdToNumber(entity));
  });

  it("can remove and destroy entities after a query", () => {
    const world = new World();
    const entity = world.createEntity();
    world.addComponent(entity, ValueType, 1);
    const commands = world.commands();

    for (const [current] of world.query(ValueType)) {
      commands.removeComponent(current, ValueType);
      commands.destroyEntity(current);
    }
    commands.flush();

    expect(world.entities.exists(entity)).toBe(false);
    expect([...world.query(ValueType)]).toEqual([]);
  });

  it("cancels unflushed reservations when discarded", () => {
    const world = new World();
    const commands = world.commands();
    const entity = commands.createEntity();
    commands.discard();

    expect(world.entities.isReserved(entity)).toBe(false);
    expect(world.entities.exists(entity)).toBe(false);
  });
});
