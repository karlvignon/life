import { describe, expect, it } from "vitest";
import { defineComponent } from "./ComponentType";
import { Scheduler } from "./Scheduler";
import { SystemPhase, type System } from "./System";
import { World } from "./World";

const MarkerType = defineComponent<string>("marker");

function recordingSystem(
  name: string,
  phase: SystemPhase,
  output: string[],
  options: Partial<System> = {},
): System {
  return {
    name,
    phase,
    ...options,
    execute: () => output.push(name),
  };
}

describe("Scheduler", () => {
  it("uses explicit phases, priority and stable registration order", () => {
    const calls: string[] = [];
    const scheduler = new Scheduler()
      .addSystem(recordingSystem("render", SystemPhase.Render, calls))
      .addSystem(recordingSystem("input-a", SystemPhase.Input, calls))
      .addSystem(recordingSystem("input-b", SystemPhase.Input, calls))
      .addSystem(
        recordingSystem("input-first", SystemPhase.Input, calls, {
          priority: -1,
        }),
      );

    scheduler.run(new World());
    expect(calls).toEqual(["input-first", "input-a", "input-b", "render"]);
  });

  it("honors dependencies and rejects cycles or impossible phase edges", () => {
    const calls: string[] = [];
    const scheduler = new Scheduler()
      .addSystem(
        recordingSystem("b", SystemPhase.Simulation, calls, { after: ["a"] }),
      )
      .addSystem(recordingSystem("a", SystemPhase.Simulation, calls));
    expect(scheduler.getExecutionOrder()).toEqual(["a", "b"]);

    const cyclic = new Scheduler()
      .addSystem(
        recordingSystem("a", SystemPhase.Simulation, [], { after: ["b"] }),
      )
      .addSystem(
        recordingSystem("b", SystemPhase.Simulation, [], { after: ["a"] }),
      );
    expect(() => cyclic.getExecutionOrder()).toThrow(/cycle/i);

    const impossible = new Scheduler()
      .addSystem(
        recordingSystem("input", SystemPhase.Input, [], { after: ["render"] }),
      )
      .addSystem(recordingSystem("render", SystemPhase.Render, []));
    expect(() => impossible.getExecutionOrder()).toThrow(/phase order/);
  });

  it("flushes deferred commands between phases", () => {
    const world = new World();
    const observed: string[] = [];
    const scheduler = new Scheduler()
      .addSystem({
        name: "spawn",
        phase: SystemPhase.Input,
        execute: ({ commands }) => {
          const entity = commands.createEntity();
          commands.addComponent(entity, MarkerType, "ready");
          observed.push(String([...world.query(MarkerType)].length));
        },
      })
      .addSystem({
        name: "observe",
        phase: SystemPhase.PreSimulation,
        execute: () =>
          observed.push(String([...world.query(MarkerType)].length)),
      });

    scheduler.run(world);
    expect(observed).toEqual(["0", "1"]);
  });

  it("flushes deferred commands before a system that requests a sync point", () => {
    const world = new World();
    const seen: number[] = [];
    const count = () => [...world.query(MarkerType)].length;
    const scheduler = new Scheduler()
      .addSystem({
        name: "spawn",
        phase: SystemPhase.Simulation,
        execute: ({ commands }) => {
          commands.addComponent(commands.createEntity(), MarkerType, "a");
        },
      })
      .addSystem({
        name: "same-phase",
        phase: SystemPhase.Simulation,
        after: ["spawn"],
        execute: () => seen.push(count()),
      })
      .addSystem({
        name: "synced",
        phase: SystemPhase.Simulation,
        after: ["same-phase"],
        flushCommandsBefore: true,
        execute: () => seen.push(count()),
      });

    scheduler.run(world);

    expect(seen).toEqual([0, 1]);
  });

  it("undoes staged mutations of a failed phase, not direct ones", () => {
    const world = new World();
    const wallet = { direct: 10, staged: 10, deferred: 10 };
    const scheduler = new Scheduler()
      .addSystem({
        name: "spend",
        phase: SystemPhase.Simulation,
        execute: ({ commands }) => {
          wallet.direct -= 1;
          commands.stageResourceMutation(
            () => (wallet.staged -= 1),
            () => (wallet.staged += 1),
          );
          commands.defer(() => (wallet.deferred -= 1));
          commands.addComponent(commands.createEntity(), MarkerType, "bought");
        },
      })
      .addSystem({
        name: "fail",
        phase: SystemPhase.Simulation,
        after: ["spend"],
        execute: () => {
          throw new Error("phase failed");
        },
      });

    expect(() => scheduler.run(world)).toThrow("phase failed");

    // Rien n'a été acheté : seule l'écriture directe a quand même débité.
    expect([...world.query(MarkerType)]).toEqual([]);
    expect(wallet).toEqual({ direct: 9, staged: 10, deferred: 10 });
  });
});
