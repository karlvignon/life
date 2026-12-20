import type { ResourceType } from "../ECS/ComponentType";
import { Scheduler } from "../ECS/Scheduler";
import type { System } from "../ECS/System";
import { World } from "../ECS/World";
import { DomainEventQueue } from "../Events/DomainEventQueue";
import type { GameDomainEventMap } from "../Events/GameEvents";
import { DeltaTimeResource, DomainEventsResource } from "./RuntimeResources";

export class GameRuntime {
  readonly world: World;
  readonly scheduler: Scheduler;
  private readonly disposables: Array<() => void> = [];
  private destroyed = false;

  constructor(world = new World(), scheduler = new Scheduler()) {
    this.world = world;
    this.scheduler = scheduler;
    this.world.resources.add(DeltaTimeResource, { milliseconds: 0 });
    this.world.resources.add(
      DomainEventsResource,
      new DomainEventQueue<GameDomainEventMap>(),
    );
  }

  addResource<T>(type: ResourceType<T>, resource: T): this {
    this.assertAlive();
    this.world.resources.add(type, resource);
    return this;
  }

  addSystem(system: System): this {
    this.assertAlive();
    this.scheduler.addSystem(system);
    return this;
  }

  addDisposable(dispose: () => void): this {
    this.assertAlive();
    this.disposables.push(dispose);
    return this;
  }

  tick(dtMs: number): void {
    this.assertAlive();
    if (!Number.isFinite(dtMs) || dtMs < 0) {
      throw new RangeError("dtMs must be a non-negative finite number");
    }
    this.world.resources.get(DeltaTimeResource).milliseconds = dtMs;
    this.scheduler.run(this.world);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    const errors: unknown[] = [];
    for (const dispose of [...this.disposables].reverse()) {
      try {
        dispose();
      } catch (error) {
        errors.push(error);
      }
    }
    this.disposables.length = 0;
    this.world.resources.tryGet(DomainEventsResource)?.clear();
    this.scheduler.clear();
    this.world.clear();
    if (errors.length > 0) {
      const failure = new Error("GameRuntime destroy failed");
      Object.assign(failure, { errors });
      throw failure;
    }
  }

  private assertAlive(): void {
    if (this.destroyed) throw new Error("GameRuntime is destroyed");
  }
}
