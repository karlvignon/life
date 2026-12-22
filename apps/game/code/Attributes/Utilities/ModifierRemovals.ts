import type { AttributeId } from "@/shared/contracts/Attribute";
import {
  LifeIdentityComponentType,
  LivingCellTag,
} from "../../Core/Contracts/Cell.contract";
import type { World } from "../../Core/ECS/World";
import { AttributeChangeLogResource } from "../Resources/AttributeChangeLog.resource";
import { ModifierStoreResource } from "../Resources/ModifierStore.resource";
import type { ActiveModifierEntry } from "../Types/ActiveModifier.type";
import { createCellAttributeWriter } from "./AttributeWrites";

/**
 * Conséquences de modificateurs tombés pour les cellules qui les portaient :
 * leurs invariants sont rétablis (une vie maximale qui baisse rabote la vie)
 * et le changement est noté pour les observateurs. Les modificateurs de case
 * ne changent l'état d'aucune cellule.
 */
export function settleCellsAfterRemoval(
  world: World,
  removed: ReadonlyArray<ActiveModifierEntry>,
): void {
  const attributesByLifeId = new Map<string, Set<AttributeId>>();
  for (const { target, modifier } of removed) {
    if (target.kind !== "cell") continue;
    const attributes = attributesByLifeId.get(target.lifeId);
    if (attributes) attributes.add(modifier.attribute);
    else attributesByLifeId.set(target.lifeId, new Set([modifier.attribute]));
  }
  if (attributesByLifeId.size === 0) return;

  const log = world.resources.get(AttributeChangeLogResource);
  const writer = createCellAttributeWriter(world);
  for (const [entity, , identity] of world.query(
    LivingCellTag,
    LifeIdentityComponentType,
  )) {
    const attributes = attributesByLifeId.get(identity.lifeId);
    if (!attributes) continue;
    for (const attribute of attributes) log.mark(entity, attribute);
    writer.settle(entity);
  }
}

/** Retire les modificateurs échus au cycle courant. */
export function expireModifiers(world: World, currentCycle: number): void {
  settleCellsAfterRemoval(
    world,
    world.resources.get(ModifierStoreResource).expireBeforeCycle(currentCycle),
  );
}

/**
 * Une cellule disparaît : elle emporte les modificateurs liés à sa vie, où
 * qu'ils soient posés, et ceux qu'elle portait.
 */
export function releaseCellModifiers(world: World, lifeId: string): void {
  const store = world.resources.get(ModifierStoreResource);
  const removed = store.removeSource(lifeId);
  store.removeCell(lifeId);
  settleCellsAfterRemoval(world, removed);
}
