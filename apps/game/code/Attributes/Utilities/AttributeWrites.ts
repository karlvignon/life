import {
  clampAttribute,
  type StoredCellAttributeId,
} from "@/shared/contracts/Attribute";
import { resolveDamage } from "@/shared/contracts/Effect";
import {
  ReproductionComponentType,
  VitalityComponentType,
} from "../../Core/Contracts/Cell.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import { AttributeChangeLogResource } from "../Resources/AttributeChangeLog.resource";
import {
  createCellAttributeReader,
  type CellAttributeReader,
} from "./CellAttributes";

/**
 * Seul chemin d'écriture des attributs de cellule : aucun autre fichier
 * n'affecte `life`, `maximumLife` ou `points` (règle ESLint), et seul le
 * moteur d'attributs s'en sert. Une règle de jeu passe par un effet
 * (`EffectApplication`).
 *
 * L'écrivain tient les invariants des attributs :
 *
 * - une base reste dans les bornes de son attribut ;
 * - `life` ne dépasse jamais `maximumLife` courant, modificateurs appliqués.
 *
 * Chaque écriture est notée dans le journal des changements. L'écrivain ne
 * décide ni de la mort ni du rendu : il retourne ce qui a été appliqué.
 */
export interface CellAttributeWriter {
  /**
   * Inflige un coup : réduit par `damageResistance`, puis retiré à `life`.
   * Retourne les dégâts retenus contre la cellule, 0 s'il est absorbé.
   */
  applyDamage(entity: EntityId, amount: number): number;
  /**
   * Rend de la vie sans dépasser `maximumLife` courant. Retourne le soin
   * réellement reçu.
   */
  applyHeal(entity: EntityId, amount: number): number;
  /**
   * Ajoute `value` à la base d'un attribut stocké, dans ses bornes. Retourne
   * ce qui a réellement été ajouté.
   */
  addToBase(
    entity: EntityId,
    attribute: StoredCellAttributeId,
    value: number,
  ): number;
  /**
   * Rétablit `life ≤ maximumLife` après un changement de la vie maximale
   * courante (modificateur posé, tombé ou devenu actif). Retourne la vie
   * retirée.
   */
  settle(entity: EntityId): number;
}

export function createCellAttributeWriter(
  world: World,
  attributes: CellAttributeReader = createCellAttributeReader(world),
): CellAttributeWriter {
  const log = world.resources.get(AttributeChangeLogResource);

  /** Écrit `life` dans ses bornes et retourne la variation réelle. */
  const writeLife = (entity: EntityId, next: number): number => {
    const vitality = world.requireComponent(entity, VitalityComponentType);
    const bounded = clampAttribute(
      "life",
      Math.min(next, attributes.current(entity, "maximumLife")),
    );
    const delta = bounded - vitality.life;
    if (delta !== 0) {
      vitality.life = bounded;
      log.mark(entity, "life");
    }
    return delta;
  };

  const lifeOf = (entity: EntityId): number =>
    world.requireComponent(entity, VitalityComponentType).life;

  const settle = (entity: EntityId): number => {
    const removed = Math.max(0, -writeLife(entity, lifeOf(entity)));
    // Vie rabotée jusqu'à zéro : aucun coup ne l'a signalée, on la note.
    if (removed > 0 && lifeOf(entity) <= 0) log.markDepleted(entity);
    return removed;
  };

  return {
    applyDamage(entity, amount) {
      const damage = resolveDamage(
        amount,
        attributes.current(entity, "damageResistance"),
      );
      if (damage === 0) return 0;
      writeLife(entity, lifeOf(entity) - damage);
      return damage;
    },
    applyHeal(entity, amount) {
      return writeLife(entity, lifeOf(entity) + Math.max(0, amount));
    },
    addToBase(entity, attribute, value) {
      switch (attribute) {
        case "life":
          return writeLife(entity, lifeOf(entity) + value);
        case "maximumLife": {
          const vitality = world.requireComponent(
            entity,
            VitalityComponentType,
          );
          const next = clampAttribute(attribute, vitality.maximumLife + value);
          const delta = next - vitality.maximumLife;
          if (delta === 0) return 0;
          vitality.maximumLife = next;
          log.mark(entity, attribute);
          settle(entity);
          return delta;
        }
        case "reproductionPoints": {
          const reproduction = world.requireComponent(
            entity,
            ReproductionComponentType,
          );
          const next = clampAttribute(attribute, reproduction.points + value);
          const delta = next - reproduction.points;
          if (delta === 0) return 0;
          reproduction.points = next;
          log.mark(entity, attribute);
          return delta;
        }
      }
    },
    settle,
  };
}
