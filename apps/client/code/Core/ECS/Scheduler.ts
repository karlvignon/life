import {
  SYSTEM_PHASES,
  type System,
  type SystemContext,
  SystemPhase,
} from "./System";
import type { AccessType } from "./ComponentType";
import type { World } from "./World";

/** Ce qu'un système déclare, dans l'ordre où la frame l'exécute. */
export interface SystemDescription {
  readonly name: string;
  readonly phase: SystemPhase;
  readonly priority: number | undefined;
  readonly after: readonly string[];
  readonly before: readonly string[];
  readonly reads: readonly AccessType[];
  readonly writes: readonly AccessType[];
}

interface RegisteredSystem {
  readonly system: System;
  readonly registrationIndex: number;
}

const PHASE_INDEX = new Map(
  SYSTEM_PHASES.map((phase, index) => [phase, index] as const),
);

export class Scheduler {
  private readonly registered: RegisteredSystem[] = [];
  private ordered: readonly RegisteredSystem[] | null = null;

  addSystem(system: System): this {
    if (
      this.registered.some(
        ({ system: current }) => current.name === system.name,
      )
    ) {
      throw new Error(`System ${system.name} is already registered`);
    }
    if (!PHASE_INDEX.has(system.phase)) {
      throw new Error(`System ${system.name} has an unknown phase`);
    }
    if (system.priority !== undefined && !Number.isFinite(system.priority)) {
      throw new Error(`System ${system.name} has an invalid priority`);
    }
    this.registered.push({
      system,
      registrationIndex: this.registered.length,
    });
    this.ordered = null;
    return this;
  }

  hasSystem(name: string): boolean {
    return this.registered.some(({ system }) => system.name === name);
  }

  getExecutionOrder(): readonly string[] {
    return this.compile().map(({ system }) => system.name);
  }

  /** Contrat de frame : chaque système et ses déclarations, en ordre. */
  describe(): readonly SystemDescription[] {
    return this.compile().map(({ system }) => ({
      name: system.name,
      phase: system.phase,
      priority: system.priority,
      after: system.after ?? [],
      before: system.before ?? [],
      reads: system.reads ?? [],
      writes: system.writes ?? [],
    }));
  }

  run(world: World): void {
    const ordered = this.compile();
    for (const phase of SYSTEM_PHASES) {
      const commands = world.commands();
      const context: SystemContext = { world, commands };
      try {
        for (const entry of ordered) {
          if (entry.system.phase !== phase) continue;
          if (entry.system.runIf && !entry.system.runIf(world)) continue;
          if (entry.system.flushCommandsBefore) commands.flush();
          this.executeSystem(entry.system, context);
        }
        commands.flush();
      } catch (error) {
        commands.discard();
        throw error;
      }
    }
  }

  clear(): void {
    this.registered.length = 0;
    this.ordered = null;
  }

  /** Point d'extension des outils de test (voir `Testing/AccessRecorder`). */
  protected executeSystem(system: System, context: SystemContext): void {
    system.execute(context);
  }

  private compile(): readonly RegisteredSystem[] {
    if (this.ordered) {
      return this.ordered;
    }

    const byName = new Map(
      this.registered.map((entry) => [entry.system.name, entry] as const),
    );
    const outgoing = new Map<string, Set<string>>();
    const indegree = new Map<string, number>();
    for (const { system } of this.registered) {
      outgoing.set(system.name, new Set());
      indegree.set(system.name, 0);
    }

    const addEdge = (from: string, to: string): void => {
      if (!byName.has(from)) {
        throw new Error(`Unknown system dependency: ${from}`);
      }
      if (!byName.has(to)) {
        throw new Error(`Unknown system dependency: ${to}`);
      }
      const targets = outgoing.get(from)!;
      if (!targets.has(to)) {
        targets.add(to);
        indegree.set(to, indegree.get(to)! + 1);
      }
    };

    for (const { system } of this.registered) {
      for (const dependency of system.after ?? []) {
        addEdge(dependency, system.name);
      }
      for (const dependency of system.before ?? []) {
        addEdge(system.name, dependency);
      }
    }

    for (const [from, targets] of outgoing) {
      for (const to of targets) {
        const fromPhase = byName.get(from)!.system.phase;
        const toPhase = byName.get(to)!.system.phase;
        if (PHASE_INDEX.get(fromPhase)! > PHASE_INDEX.get(toPhase)!) {
          throw new Error(
            `Dependency ${from} -> ${to} contradicts phase order`,
          );
        }
      }
    }

    const compare = (
      left: RegisteredSystem,
      right: RegisteredSystem,
    ): number => {
      const phaseDifference =
        PHASE_INDEX.get(left.system.phase)! -
        PHASE_INDEX.get(right.system.phase)!;
      if (phaseDifference !== 0) return phaseDifference;
      const priorityDifference =
        (left.system.priority ?? 0) - (right.system.priority ?? 0);
      if (priorityDifference !== 0) return priorityDifference;
      return left.registrationIndex - right.registrationIndex;
    };

    const ready = this.registered
      .filter(({ system }) => indegree.get(system.name) === 0)
      .sort(compare);
    const result: RegisteredSystem[] = [];

    while (ready.length > 0) {
      const entry = ready.shift()!;
      result.push(entry);
      for (const target of outgoing.get(entry.system.name)!) {
        const nextIndegree = indegree.get(target)! - 1;
        indegree.set(target, nextIndegree);
        if (nextIndegree === 0) {
          ready.push(byName.get(target)!);
          ready.sort(compare);
        }
      }
    }

    if (result.length !== this.registered.length) {
      const cycleMembers = this.registered
        .filter(({ system }) => indegree.get(system.name)! > 0)
        .map(({ system }) => system.name)
        .join(", ");
      throw new Error(`System dependency cycle detected: ${cycleMembers}`);
    }

    this.ordered = Object.freeze(result);
    return this.ordered;
  }
}

export { SystemPhase };
