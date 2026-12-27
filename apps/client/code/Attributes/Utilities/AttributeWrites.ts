import {
  ReproductionComponentType,
  VitalityComponentType,
} from "../../Core/Contracts/Cell.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import { AttributeChangeLogResource } from "../Resources/AttributeChangeLog.resource";

/**
 * Seul chemin d'écriture des attributs de cellule : aucun autre fichier
 * n'affecte `life`, `maximumLife` ou `points` (règle ESLint). Les règles de
 * jeu sont sur le serveur (`engine/attributes/effects.ts`) : ici, seule la
 * réplication écrit.
 */

/** Bases stockées d'une cellule, telles qu'elles se répliquent. */
export interface CellAttributeBases {
  readonly life: number;
  readonly maximumLife: number;
  readonly reproductionPoints: number;
}

/**
 * Recopie sur une réplique les bases décidées par l'autorité, et note ce qui
 * a changé pour le rendu. Aucun invariant n'est rétabli ici : l'autorité les
 * a tenus, et une réplique ne corrige pas ce qu'elle reçoit.
 */
export function restoreCellAttributeBases(
  world: World,
  entity: EntityId,
  bases: CellAttributeBases,
): void {
  const log = world.resources.get(AttributeChangeLogResource);
  const vitality = world.requireComponent(entity, VitalityComponentType);
  if (vitality.life !== bases.life) {
    vitality.life = bases.life;
    log.mark(entity, "life");
  }
  if (vitality.maximumLife !== bases.maximumLife) {
    vitality.maximumLife = bases.maximumLife;
    log.mark(entity, "maximumLife");
  }
  const reproduction = world.requireComponent(
    entity,
    ReproductionComponentType,
  );
  if (reproduction.points !== bases.reproductionPoints) {
    reproduction.points = bases.reproductionPoints;
    log.mark(entity, "reproductionPoints");
  }
}
