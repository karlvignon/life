import type { AccessMode, AccessProbe, AccessType } from "../ComponentType";
import { Scheduler } from "../Scheduler";
import type { System, SystemContext } from "../System";
import type { World } from "../World";

/**
 * Note ce que chaque système touche réellement, pour le comparer à ses
 * déclarations `reads` / `writes`.
 *
 * Limite : une ressource est un objet mutable, sa lecture et sa modification
 * passent toutes deux par `resources.get`. La sonde garantit donc qu'un accès
 * est déclaré, et qu'un changement structurel (ajout, retrait, remplacement)
 * l'est en écriture ; pas qu'une ressource déclarée en lecture n'est jamais
 * modifiée.
 */
export class AccessRecorder implements AccessProbe {
  private current: string | null = null;
  private readonly accesses = new Map<string, Map<AccessType, AccessMode>>();

  note(type: AccessType, mode: AccessMode): void {
    if (this.current === null) return;
    const accesses = this.accesses.get(this.current) ?? new Map();
    this.accesses.set(this.current, accesses);
    if (mode === "write" || !accesses.has(type)) accesses.set(type, mode);
  }

  capture(): unknown {
    return this.current;
  }

  enter(scope: unknown): unknown {
    const previous = this.current;
    this.current = scope as string | null;
    return previous;
  }

  /** Ce que ce système a réellement touché, par description de type. */
  touchedBy(system: string): ReadonlySet<string> {
    return new Set(
      [...(this.accesses.get(system)?.keys() ?? [])].map(
        ({ description }) => description,
      ),
    );
  }

  /**
   * Accès observés et absents des déclarations, un message par écart.
   * `services` décrit les frontières de service : ce qu'un système atteint à
   * travers une façade qu'il déclare n'a pas à être redéclaré.
   */
  undeclaredAccesses(
    scheduler: Scheduler,
    services: ReadonlyArray<ServiceCoverage> = [],
  ): string[] {
    const violations: string[] = [];
    for (const { name, reads, writes } of scheduler.describe()) {
      const writable = new Set<AccessType>(writes);
      const readable = new Set<AccessType>([...reads, ...writes]);
      for (const { facade, covers } of services) {
        if (!readable.has(facade)) continue;
        const target = writable.has(facade) ? [readable, writable] : [readable];
        for (const set of target) for (const type of covers) set.add(type);
      }
      for (const [type, mode] of this.accesses.get(name) ?? []) {
        if (!readable.has(type)) {
          violations.push(
            `${name} ${mode === "write" ? "changes" : "reads"} ${type.description} (undeclared)`,
          );
        } else if (mode === "write" && !writable.has(type)) {
          violations.push(
            `${name} changes ${type.description} (declared as read)`,
          );
        }
      }
    }
    return violations.sort();
  }
}

/**
 * Frontière de service : un système qui déclare `facade` atteint aussi
 * `covers` à travers elle, en lecture seule si la façade l'est.
 */
export interface ServiceCoverage {
  readonly facade: AccessType;
  readonly covers: readonly AccessType[];
}

/** Ordonnanceur qui attribue chaque accès au système en cours d'exécution. */
export class RecordingScheduler extends Scheduler {
  readonly recorder = new AccessRecorder();

  /** Branche la sonde sur le monde que cet ordonnanceur fait tourner. */
  attach(world: World): this {
    world.accessProbe = this.recorder;
    return this;
  }

  protected override executeSystem(
    system: System,
    context: SystemContext,
  ): void {
    const previous = this.recorder.enter(system.name);
    try {
      super.executeSystem(system, context);
    } finally {
      this.recorder.enter(previous);
    }
  }
}
