import { describe, expect, it } from "vitest";
import { defineComponent, defineResource, defineTag } from "./ComponentType";
import { Scheduler } from "./Scheduler";
import { SystemPhase, type System } from "./System";
import { RecordingScheduler } from "./Testing/AccessRecorder";
import { World } from "./World";

const PositionType = defineComponent<{ x: number }>("test.position");
const LabelType = defineComponent<string>("test.label");
const DeadTag = defineTag("test.dead");
const CounterResource = defineResource<{ value: number }>("test.counter");
const LogResource = defineResource<string[]>("test.log");

function system(
  name: string,
  execute: System["execute"],
  options: Partial<System> = {},
): System {
  return { name, phase: SystemPhase.Simulation, execute, ...options };
}

describe("tags and query exclusion", () => {
  it("filters out the entities carrying an excluded tag", () => {
    const world = new World();
    const alive = world.createEntity();
    const dead = world.createEntity();
    world.addComponent(alive, PositionType, { x: 1 });
    world.addComponent(dead, PositionType, { x: 2 });
    world.addTag(dead, DeadTag);

    expect([...world.query(PositionType)].map(([entity]) => entity)).toEqual([
      alive,
      dead,
    ]);
    expect(
      [...world.query(PositionType).without(DeadTag)].map(([entity]) => entity),
    ).toEqual([alive]);
    expect([...world.query(PositionType, DeadTag)]).toEqual([
      [dead, { x: 2 }, true],
    ]);
  });

  it("adds a tag through the command buffer, at flush", () => {
    const world = new World();
    const entity = world.createEntity();
    const commands = world.commands().addTag(entity, DeadTag);
    expect(world.hasComponent(entity, DeadTag)).toBe(false);

    commands.flush();
    expect(world.hasComponent(entity, DeadTag)).toBe(true);
  });
});

describe("removal observers", () => {
  it("reacts to a removed component and to a destroyed entity", () => {
    const world = new World();
    const seen: Array<[unknown, string]> = [];
    world.observeRemoved(LabelType, (entity, label) =>
      seen.push([entity, label]),
    );
    const removed = world.createEntity();
    const destroyed = world.createEntity();
    const unrelated = world.createEntity();
    world.addComponent(removed, LabelType, "removed");
    world.addComponent(destroyed, LabelType, "destroyed");
    world.addComponent(unrelated, PositionType, { x: 0 });

    world.removeComponent(removed, LabelType);
    world.destroyEntity(destroyed);
    world.destroyEntity(unrelated);
    // Un retrait sans composant ne signale rien.
    world.removeComponent(removed, LabelType);

    expect(seen).toEqual([
      [removed, "removed"],
      [destroyed, "destroyed"],
    ]);
  });

  it("notifies once the entity is entirely gone, and only at flush", () => {
    const world = new World();
    const entity = world.createEntity();
    world.addComponent(entity, LabelType, "cell");
    world.addComponent(entity, PositionType, { x: 3 });
    let stillThere: boolean | null = null;
    world.observeRemoved(LabelType, (removed) => {
      stillThere =
        world.entities.exists(removed) ||
        world.hasComponent(removed, PositionType);
    });

    const commands = world.commands().destroyEntity(entity);
    expect(stillThere).toBeNull();
    commands.flush();
    expect(stillThere).toBe(false);
  });

  it("stops notifying once unsubscribed", () => {
    const world = new World();
    let calls = 0;
    const unsubscribe = world.observeRemoved(LabelType, () => calls++);
    const entity = world.createEntity();
    world.addComponent(entity, LabelType, "a");
    unsubscribe();
    world.destroyEntity(entity);
    expect(calls).toBe(0);
  });
});

describe("run conditions", () => {
  it("skips a system, and its sync point, while its condition is false", () => {
    const world = new World();
    world.resources.add(CounterResource, { value: 0 });
    world.resources.add(LogResource, []);
    const log = world.resources.get(LogResource);
    const scheduler = new Scheduler()
      .addSystem(
        system("queue", ({ commands }) => {
          commands.defer(() => log.push("flushed"));
        }),
      )
      .addSystem(
        system("gated", () => void log.push("gated"), {
          after: ["queue"],
          flushCommandsBefore: true,
          runIf: (current) => current.resources.get(CounterResource).value > 0,
        }),
      );

    scheduler.run(world);
    // Sans le système, sa synchronisation n'a pas lieu : le flush de fin de
    // phase applique la commande.
    expect(log).toEqual(["flushed"]);

    log.length = 0;
    world.resources.get(CounterResource).value = 1;
    scheduler.run(world);
    expect(log).toEqual(["flushed", "gated"]);
  });
});

describe("frame description and access recording", () => {
  it("describes the systems in execution order with their declarations", () => {
    const scheduler = new Scheduler()
      .addSystem(
        system("second", () => {}, {
          after: ["first"],
          reads: [PositionType],
          writes: [CounterResource],
        }),
      )
      .addSystem(system("first", () => {}, { priority: 5 }));

    expect(scheduler.describe()).toEqual([
      {
        name: "first",
        phase: SystemPhase.Simulation,
        priority: 5,
        after: [],
        before: [],
        reads: [],
        writes: [],
      },
      {
        name: "second",
        phase: SystemPhase.Simulation,
        priority: undefined,
        after: ["first"],
        before: [],
        reads: [PositionType],
        writes: [CounterResource],
      },
    ]);
  });

  it("reports what a system touches without declaring it", () => {
    const world = new World();
    world.resources.add(CounterResource, { value: 0 });
    world.resources.add(LogResource, []);
    const entity = world.createEntity();
    world.addComponent(entity, PositionType, { x: 0 });
    const scheduler = new RecordingScheduler().attach(world);
    scheduler
      .addSystem(
        system(
          "honest",
          ({ world: current, commands }) => {
            for (const [, position] of current.query(PositionType)) {
              position.x += current.resources.get(CounterResource).value;
            }
            commands.defer(() => current.resources.get(LogResource).push("x"));
          },
          { reads: [CounterResource], writes: [PositionType, LogResource] },
        ),
      )
      .addSystem(
        system(
          "sloppy",
          ({ world: current, commands }) => {
            current.resources.get(CounterResource).value++;
            commands.addTag(entity, DeadTag);
            commands.addComponent(entity, LabelType, "x");
            // Attribuée au système qui l'a différée, pas au flush.
            commands.defer(() => current.resources.get(LogResource).push("y"));
          },
          { reads: [LabelType] },
        ),
      );

    scheduler.run(world);

    expect(scheduler.recorder.undeclaredAccesses(scheduler)).toEqual([
      "sloppy changes test.dead (undeclared)",
      "sloppy changes test.label (declared as read)",
      "sloppy reads test.counter (undeclared)",
      "sloppy reads test.log (undeclared)",
    ]);

    // Une façade déclarée couvre ce qu'elle atteint, dans son mode.
    const services = [
      { facade: LabelType, covers: [CounterResource, LogResource, DeadTag] },
    ];
    expect(scheduler.recorder.undeclaredAccesses(scheduler, services)).toEqual([
      "sloppy changes test.dead (declared as read)",
      "sloppy changes test.label (declared as read)",
    ]);
  });
});
