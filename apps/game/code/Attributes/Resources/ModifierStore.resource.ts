import { defineResource } from "../../Core/ECS/ComponentType";
import type {
  ActiveModifierEntry,
  ActiveModifierRecord,
  ModifierTarget,
} from "@/server/src/content/activeModifiers";

/**
 * Les modificateurs actifs reçus du serveur, qu'ils visent une case ou une
 * cellule. Le magasin n'applique aucune règle : empilement, échéance et
 * retrait à la mort d'une cellule se décident dans le moteur
 * (`apps/server/src/engine/attributes/modifiers.ts`), qui envoie chaque pose
 * et chaque retrait.
 *
 * Chaque entrée est une donnée pure ; l'index ne sert qu'à la retrouver par
 * cible. Une case est adressée par ses coordonnées : l'appelant n'a pas à
 * connaître les dimensions de la grille.
 */
export class ModifierStore {
  private readonly entries = new Map<number, ActiveModifierEntry>();
  private readonly byTarget = new Map<string, Set<number>>();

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

  clear(): void {
    this.entries.clear();
    this.byTarget.clear();
  }

  /** État complet, dans l'ordre de pose. */
  snapshot(): ReadonlyArray<ActiveModifierEntry> {
    return [...this.entries.values()];
  }

  /** Remplace l'état par l'état complet reçu. */
  restore(entries: ReadonlyArray<ActiveModifierEntry>): void {
    this.clear();
    for (const entry of [...entries].sort((a, b) => a.id - b.id)) {
      if (this.entries.has(entry.id)) {
        throw new RangeError(`Duplicate modifier entry: ${entry.id}`);
      }
      this.index(entry);
    }
  }

  /** Pose une entrée telle que le serveur l'a créée, rang compris. */
  insertReplicated(entry: ActiveModifierEntry): void {
    this.delete(entry.id);
    this.index(entry);
  }

  /** Retire l'entrée de ce rang, et la retourne si elle existait. */
  removeReplicated(id: number): ActiveModifierEntry | undefined {
    const entry = this.entries.get(id);
    this.delete(id);
    return entry;
  }

  private index(entry: ActiveModifierEntry): void {
    const frozen = Object.freeze({
      ...entry,
      target: Object.freeze({ ...entry.target }),
      modifier: Object.freeze({ ...entry.modifier }),
    });
    this.entries.set(frozen.id, frozen);
    addTo(this.byTarget, targetKey(frozen.target), frozen.id);
  }

  private delete(id: number): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    removeFrom(this.byTarget, targetKey(entry.target), id);
  }

  private recordsOf(key: string): ReadonlyArray<ActiveModifierRecord> {
    return this.entriesOf(key).map(({ modifier }) => modifier);
  }

  private entriesOf(key: string): ReadonlyArray<ActiveModifierEntry> {
    const ids = this.byTarget.get(key);
    if (!ids) return [];
    return [...ids].map((id) => this.entries.get(id)!);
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
