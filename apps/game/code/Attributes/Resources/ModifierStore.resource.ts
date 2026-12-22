import {
  isCellAttributeId,
  isTileAttributeId,
} from "@/shared/contracts/Attribute";
import { defineResource } from "../../Core/ECS/ComponentType";
import type {
  ActiveModifierEntry,
  ActiveModifierRecord,
  ModifierPlacement,
  ModifierTarget,
} from "../Types/ActiveModifier.type";

/**
 * Store unique des modificateurs actifs, qu'ils visent une case ou une
 * cellule. Un attribut de case se pose sur une case, un attribut de cellule
 * sur une cellule : le store refuse le reste.
 *
 * Empilement : une source ne tient qu'un modificateur d'un nom donné sur une
 * cible. Le reposer remplace le précédent et repart sur sa nouvelle durée ;
 * deux sources, ou deux noms, se cumulent.
 *
 * Chaque entrée est une donnée pure ; les index ne servent qu'à la retrouver
 * par cible ou par source, et se reconstruisent depuis `snapshot()`. Une case
 * est adressée par ses coordonnées : l'appelant n'a pas à connaître les
 * dimensions de la grille.
 */
export class ModifierStore {
  private readonly entries = new Map<number, ActiveModifierEntry>();
  private readonly byTarget = new Map<string, Set<number>>();
  /** Entrées qui disparaissent avec leur cellule source. */
  private readonly byBoundSource = new Map<string, Set<number>>();
  private sequence = 0;

  get size(): number {
    return this.entries.size;
  }

  getAt(x: number, y: number): ReadonlyArray<ActiveModifierRecord> {
    return this.recordsOf(tileKey(x, y));
  }

  getForCell(lifeId: string): ReadonlyArray<ActiveModifierRecord> {
    return this.recordsOf(cellKey(lifeId));
  }

  /** Entrées posées sur la case, avec leur échéance : pour l'observation. */
  entriesAt(x: number, y: number): ReadonlyArray<ActiveModifierEntry> {
    return this.entriesOf(tileKey(x, y));
  }

  /** Entrées portées par la cellule, avec leur échéance. */
  entriesForCell(lifeId: string): ReadonlyArray<ActiveModifierEntry> {
    return this.entriesOf(cellKey(lifeId));
  }

  addAt(
    x: number,
    y: number,
    modifier: ActiveModifierRecord,
    options: ModifierPlacement = {},
  ): void {
    if (!isTileAttributeId(modifier.attribute)) {
      throw new RangeError(`${modifier.attribute} is not a tile attribute`);
    }
    this.insert({ kind: "tile", x, y }, modifier, options);
  }

  addToCell(
    lifeId: string,
    modifier: ActiveModifierRecord,
    options: ModifierPlacement = {},
  ): void {
    if (!isCellAttributeId(modifier.attribute)) {
      throw new RangeError(`${modifier.attribute} is not a cell attribute`);
    }
    this.insert({ kind: "cell", lifeId }, modifier, options);
  }

  /**
   * Sans `sourceLifeId`, retire ce nom quel qu'en soit l'auteur. Retourne les
   * modificateurs tombés.
   */
  removeAt(
    x: number,
    y: number,
    key: string,
    sourceLifeId?: string,
  ): ReadonlyArray<ActiveModifierEntry> {
    return this.removeKey(tileKey(x, y), key, sourceLifeId);
  }

  removeFromCell(
    lifeId: string,
    key: string,
    sourceLifeId?: string,
  ): ReadonlyArray<ActiveModifierEntry> {
    return this.removeKey(cellKey(lifeId), key, sourceLifeId);
  }

  /**
   * Retire les modificateurs liés à la vie de cette cellule source, et
   * retourne ceux qui sont tombés.
   */
  removeSource(sourceLifeId: string): ReadonlyArray<ActiveModifierEntry> {
    const removed: ActiveModifierEntry[] = [];
    for (const id of [...(this.byBoundSource.get(sourceLifeId) ?? [])]) {
      removed.push(this.entries.get(id)!);
      this.delete(id);
    }
    return removed;
  }

  /** Retire les modificateurs portés par cette cellule. */
  removeCell(lifeId: string): void {
    for (const id of [...(this.byTarget.get(cellKey(lifeId)) ?? [])]) {
      this.delete(id);
    }
  }

  /** Retire les modificateurs arrivés à échéance, et les retourne. */
  expireBeforeCycle(currentCycle: number): ReadonlyArray<ActiveModifierEntry> {
    if (!Number.isSafeInteger(currentCycle) || currentCycle < 0) {
      throw new RangeError("currentCycle must be a non-negative safe integer");
    }
    const removed: ActiveModifierEntry[] = [];
    for (const entry of [...this.entries.values()]) {
      if (
        entry.expiresAfterCycle !== null &&
        entry.expiresAfterCycle < currentCycle
      ) {
        removed.push(entry);
        this.delete(entry.id);
      }
    }
    return removed;
  }

  clear(): void {
    this.entries.clear();
    this.byTarget.clear();
    this.byBoundSource.clear();
  }

  /** État complet, dans l'ordre de pose : sérialisable tel quel. */
  snapshot(): ReadonlyArray<ActiveModifierEntry> {
    return [...this.entries.values()];
  }

  /** Remplace l'état par celui d'un `snapshot()`. */
  restore(entries: ReadonlyArray<ActiveModifierEntry>): void {
    this.clear();
    this.sequence = 0;
    for (const entry of [...entries].sort((a, b) => a.id - b.id)) {
      if (this.entries.has(entry.id)) {
        throw new RangeError(`Duplicate modifier entry: ${entry.id}`);
      }
      this.index(
        Object.freeze({
          ...entry,
          target: Object.freeze({ ...entry.target }),
          modifier: Object.freeze({ ...entry.modifier }),
        }),
      );
      this.sequence = Math.max(this.sequence, entry.id);
    }
  }

  private insert(
    target: ModifierTarget,
    modifier: ActiveModifierRecord,
    options: ModifierPlacement,
  ): void {
    // Reposé par la même source : il remplace le précédent, sans cumul.
    this.removeKey(targetKey(target), modifier.key, modifier.sourceLifeId);
    this.index(
      Object.freeze({
        id: ++this.sequence,
        target: Object.freeze(target),
        modifier: Object.freeze({ ...modifier }),
        expiresAfterCycle: options.expiresAfterCycle ?? null,
        boundToSourceLifeId: options.sourceLifeId ?? null,
      }),
    );
  }

  private index(entry: ActiveModifierEntry): void {
    this.entries.set(entry.id, entry);
    addTo(this.byTarget, targetKey(entry.target), entry.id);
    if (entry.boundToSourceLifeId !== null) {
      addTo(this.byBoundSource, entry.boundToSourceLifeId, entry.id);
    }
  }

  private delete(id: number): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    removeFrom(this.byTarget, targetKey(entry.target), id);
    if (entry.boundToSourceLifeId !== null) {
      removeFrom(this.byBoundSource, entry.boundToSourceLifeId, id);
    }
  }

  private recordsOf(key: string): ReadonlyArray<ActiveModifierRecord> {
    return this.entriesOf(key).map(({ modifier }) => modifier);
  }

  private entriesOf(key: string): ReadonlyArray<ActiveModifierEntry> {
    const ids = this.byTarget.get(key);
    if (!ids) return [];
    return [...ids].map((id) => this.entries.get(id)!);
  }

  /**
   * Sans source, retire tous les modificateurs de ce nom sur la cible ; avec,
   * seulement ceux que cette cellule a posés, quelle que soit leur durée.
   */
  private removeKey(
    target: string,
    key: string,
    sourceLifeId?: string,
  ): ReadonlyArray<ActiveModifierEntry> {
    const removed: ActiveModifierEntry[] = [];
    for (const id of [...(this.byTarget.get(target) ?? [])]) {
      const entry = this.entries.get(id)!;
      if (
        entry.modifier.key === key &&
        (sourceLifeId === undefined ||
          entry.modifier.sourceLifeId === sourceLifeId)
      ) {
        removed.push(entry);
        this.delete(id);
      }
    }
    return removed;
  }
}

function tileKey(x: number, y: number): string {
  return `tile:${x}:${y}`;
}

function cellKey(lifeId: string): string {
  return `cell:${lifeId}`;
}

function targetKey(target: ModifierTarget): string {
  return target.kind === "tile"
    ? tileKey(target.x, target.y)
    : cellKey(target.lifeId);
}

function addTo(index: Map<string, Set<number>>, key: string, id: number): void {
  const ids = index.get(key);
  if (ids) ids.add(id);
  else index.set(key, new Set([id]));
}

function removeFrom(
  index: Map<string, Set<number>>,
  key: string,
  id: number,
): void {
  const ids = index.get(key);
  if (!ids) return;
  ids.delete(id);
  if (ids.size === 0) index.delete(key);
}

export const ModifierStoreResource = defineResource<ModifierStore>(
  "attributes.modifier-store",
);
