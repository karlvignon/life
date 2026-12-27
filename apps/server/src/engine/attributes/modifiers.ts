import type {
  ActiveModifierEntry,
  ActiveModifierRecord,
  ModifierPlacement,
  ModifierTarget,
} from "@/shared/content/activeModifiers";
import {
  isCellAttributeId,
  isTileAttributeId,
} from "@/shared/content/attributes";
import type { CellIndex } from "@/shared/content/map/grid";

/**
 * Modificateurs actifs de la partie, qu'ils visent une case ou une cellule,
 * et ce que le moteur d'attributs doit encore à la règle de mort.
 *
 * Empilement : une source ne tient qu'un modificateur d'un nom donné sur une
 * cible. Le reposer remplace le précédent et repart sur sa nouvelle durée ;
 * deux sources, ou deux noms, se cumulent.
 *
 * `byTarget` et `byBoundSource` ne servent qu'à retrouver une entrée : ils se
 * déduisent de `modifiers`.
 */
export interface AttributesState {
  /** Entrées par rang de pose, dans l'ordre de pose. */
  modifiers: Map<number, ActiveModifierEntry>;
  byTarget: Map<string, Set<number>>;
  /** Entrées qui disparaissent avec leur cellule source. */
  byBoundSource: Map<string, Set<number>>;
  /** Dernier rang attribué. */
  sequence: number;
  /**
   * Cellules qu'un invariant a laissées sans vie sans qu'un coup les ait
   * signalées, par `lifeId`, avec leur case : à la règle de mort.
   */
  depleted: Map<string, CellIndex>;
  /** Rangs posés ou retirés depuis la dernière lecture. */
  touched: Set<number>;
}

export function createAttributes(): AttributesState {
  return {
    modifiers: new Map(),
    byTarget: new Map(),
    byBoundSource: new Map(),
    sequence: 0,
    depleted: new Map(),
    touched: new Set(),
  };
}

/** Modificateurs posés sur la case. */
export function modifiersAt(
  attributes: AttributesState,
  x: number,
  y: number,
): ReadonlyArray<ActiveModifierRecord> {
  return recordsOf(attributes, tileKey(x, y));
}

/** Modificateurs portés par la cellule. */
export function modifiersOfCell(
  attributes: AttributesState,
  lifeId: string,
): ReadonlyArray<ActiveModifierRecord> {
  return recordsOf(attributes, cellKey(lifeId));
}

export function addTileModifier(
  attributes: AttributesState,
  x: number,
  y: number,
  modifier: ActiveModifierRecord,
  placement: ModifierPlacement = {},
): void {
  if (!isTileAttributeId(modifier.attribute)) {
    throw new RangeError(`${modifier.attribute} is not a tile attribute`);
  }
  insert(attributes, { kind: "tile", x, y }, modifier, placement);
}

export function addCellModifier(
  attributes: AttributesState,
  lifeId: string,
  modifier: ActiveModifierRecord,
  placement: ModifierPlacement = {},
): void {
  if (!isCellAttributeId(modifier.attribute)) {
    throw new RangeError(`${modifier.attribute} is not a cell attribute`);
  }
  insert(attributes, { kind: "cell", lifeId }, modifier, placement);
}

/**
 * Sans `sourceLifeId`, retire ce nom quel qu'en soit l'auteur. Retourne les
 * modificateurs tombés.
 */
export function removeTileModifier(
  attributes: AttributesState,
  x: number,
  y: number,
  key: string,
  sourceLifeId?: string,
): ReadonlyArray<ActiveModifierEntry> {
  return removeKey(attributes, tileKey(x, y), key, sourceLifeId);
}

export function removeCellModifier(
  attributes: AttributesState,
  lifeId: string,
  key: string,
  sourceLifeId?: string,
): ReadonlyArray<ActiveModifierEntry> {
  return removeKey(attributes, cellKey(lifeId), key, sourceLifeId);
}

/**
 * Retire les modificateurs liés à la vie de cette cellule source, et retourne
 * ceux qui sont tombés.
 */
export function removeBoundToSource(
  attributes: AttributesState,
  sourceLifeId: string,
): ReadonlyArray<ActiveModifierEntry> {
  const removed: ActiveModifierEntry[] = [];
  for (const id of [...(attributes.byBoundSource.get(sourceLifeId) ?? [])]) {
    removed.push(attributes.modifiers.get(id)!);
    drop(attributes, id);
  }
  return removed;
}

/** Retire les modificateurs portés par cette cellule. */
export function removeCarriedBy(
  attributes: AttributesState,
  lifeId: string,
): void {
  for (const id of [...(attributes.byTarget.get(cellKey(lifeId)) ?? [])]) {
    drop(attributes, id);
  }
}

/** Retire les modificateurs arrivés à échéance, et les retourne. */
export function removeExpired(
  attributes: AttributesState,
  currentCycle: number,
): ReadonlyArray<ActiveModifierEntry> {
  if (!Number.isSafeInteger(currentCycle) || currentCycle < 0) {
    throw new RangeError("currentCycle must be a non-negative safe integer");
  }
  const removed: ActiveModifierEntry[] = [];
  for (const entry of [...attributes.modifiers.values()]) {
    if (
      entry.expiresAfterCycle !== null &&
      entry.expiresAfterCycle < currentCycle
    ) {
      removed.push(entry);
      drop(attributes, entry.id);
    }
  }
  return removed;
}

/**
 * Plus aucun modificateur, même permanent, et plus aucune mort en attente.
 * Les rangs ne repartent pas de zéro : un rang ne désigne jamais deux
 * modificateurs dans une partie.
 */
export function clearAttributes(attributes: AttributesState): void {
  for (const id of attributes.modifiers.keys()) attributes.touched.add(id);
  attributes.modifiers.clear();
  attributes.byTarget.clear();
  attributes.byBoundSource.clear();
  attributes.depleted.clear();
}

function insert(
  attributes: AttributesState,
  target: ModifierTarget,
  modifier: ActiveModifierRecord,
  placement: ModifierPlacement,
): void {
  // Reposé par la même source : il remplace le précédent, sans cumul.
  removeKey(attributes, targetKey(target), modifier.key, modifier.sourceLifeId);
  const entry: ActiveModifierEntry = {
    id: ++attributes.sequence,
    target,
    modifier: { ...modifier },
    expiresAfterCycle: placement.expiresAfterCycle ?? null,
    boundToSourceLifeId: placement.sourceLifeId ?? null,
  };
  attributes.modifiers.set(entry.id, entry);
  attributes.touched.add(entry.id);
  addTo(attributes.byTarget, targetKey(entry.target), entry.id);
  if (entry.boundToSourceLifeId !== null) {
    addTo(attributes.byBoundSource, entry.boundToSourceLifeId, entry.id);
  }
}

function drop(attributes: AttributesState, id: number): void {
  const entry = attributes.modifiers.get(id);
  if (!entry) return;
  attributes.modifiers.delete(id);
  attributes.touched.add(id);
  removeFrom(attributes.byTarget, targetKey(entry.target), id);
  if (entry.boundToSourceLifeId !== null) {
    removeFrom(attributes.byBoundSource, entry.boundToSourceLifeId, id);
  }
}

/**
 * Sans source, retire tous les modificateurs de ce nom sur la cible ; avec,
 * seulement ceux que cette cellule a posés, quelle que soit leur durée.
 */
function removeKey(
  attributes: AttributesState,
  target: string,
  key: string,
  sourceLifeId?: string,
): ReadonlyArray<ActiveModifierEntry> {
  const removed: ActiveModifierEntry[] = [];
  for (const id of [...(attributes.byTarget.get(target) ?? [])]) {
    const entry = attributes.modifiers.get(id)!;
    if (
      entry.modifier.key === key &&
      (sourceLifeId === undefined ||
        entry.modifier.sourceLifeId === sourceLifeId)
    ) {
      removed.push(entry);
      drop(attributes, id);
    }
  }
  return removed;
}

function recordsOf(
  attributes: AttributesState,
  key: string,
): ReadonlyArray<ActiveModifierRecord> {
  const ids = attributes.byTarget.get(key);
  if (!ids) return NONE;
  return [...ids].map((id) => attributes.modifiers.get(id)!.modifier);
}

const NONE: ReadonlyArray<ActiveModifierRecord> = Object.freeze([]);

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
