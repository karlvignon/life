import {
  CellGridResource,
  CellSpatialResource,
  LifeIdentityComponentType,
  LivingCellTag,
} from "../../Core/Contracts/Cell.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import { AttributeChangeLogResource } from "../Resources/AttributeChangeLog.resource";
import { ModifierStoreResource } from "../Resources/ModifierStore.resource";
import type { ActiveModifierEntry } from "@/server/src/content/activeModifiers";

/**
 * Ce qui a changé dans le magasin de modificateurs. Une entrée ne change
 * jamais : la reposer lui donne un nouveau rang, et l'ancienne est retirée.
 */
export interface ModifierChanges {
  readonly added: ReadonlyArray<ActiveModifierEntry>;
  /** Rangs (`id`) des entrées tombées. */
  readonly removed: ReadonlyArray<number>;
}

/** Remplace le magasin d'une réplique par l'état complet de l'autorité. */
export function restoreModifiers(
  world: World,
  entries: ReadonlyArray<ActiveModifierEntry>,
): void {
  const store = world.resources.get(ModifierStoreResource);
  const previous = store.snapshot();
  store.restore(entries);
  noteAffectedCells(world, [...previous, ...entries]);
}

/**
 * Applique à une réplique les poses et les retraits décidés par l'autorité.
 * Aucune règle n'est rejouée (empilement, échéance, vie rabotée) : leurs
 * effets arrivent avec l'état des cellules. Seul le rendu est prévenu.
 */
export function applyModifierChanges(
  world: World,
  { added, removed }: ModifierChanges,
): void {
  const store = world.resources.get(ModifierStoreResource);
  const touched: ActiveModifierEntry[] = [];
  for (const id of removed) {
    const entry = store.removeReplicated(id);
    if (entry) touched.push(entry);
  }
  for (const entry of added) {
    store.insertReplicated(entry);
    touched.push(entry);
  }
  noteAffectedCells(world, touched);
}

/**
 * Note dans le journal les cellules dont une valeur courante vient de
 * bouger : celle qui porte le modificateur, ou celle qui occupe sa case.
 */
function noteAffectedCells(
  world: World,
  entries: ReadonlyArray<ActiveModifierEntry>,
): void {
  if (entries.length === 0) return;
  const log = world.resources.get(AttributeChangeLogResource);
  const grid = world.resources.tryGet(CellGridResource);
  const spatial = world.resources.tryGet(CellSpatialResource);
  let byLifeId: Map<string, EntityId> | null = null;

  for (const { target, modifier } of entries) {
    let entity: EntityId | undefined;
    if (target.kind === "tile") {
      entity =
        grid && spatial && grid.contains(target.x, target.y)
          ? spatial.getAt(target.x, target.y, grid.width)
          : undefined;
    } else {
      byLifeId ??= indexCellsByLifeId(world);
      entity = byLifeId.get(target.lifeId);
    }
    // Une case réservée par une naissance en cours n'a pas encore d'entité.
    if (entity !== undefined && world.entities.exists(entity)) {
      log.mark(entity, modifier.attribute);
    }
  }
}

function indexCellsByLifeId(world: World): Map<string, EntityId> {
  const index = new Map<string, EntityId>();
  for (const [entity, , identity] of world.query(
    LivingCellTag,
    LifeIdentityComponentType,
  )) {
    index.set(identity.lifeId, entity);
  }
  return index;
}
