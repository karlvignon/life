import { isCellAttributeId } from "@/shared/contracts/Attribute";
import type { EffectDefinition } from "@/shared/contracts/Effect";
import type { EssenceId } from "@/shared/contracts/Essence";
import {
  CellGridResource,
  LifeIdentityComponentType,
  VitalityComponentType,
} from "../../Core/Contracts/Cell.contract";
import { SimulationStepResource } from "../../Core/Contracts/Simulation.contract";
import type { CommandBuffer } from "../../Core/ECS/CommandBuffer";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import { AttributeChangeLogResource } from "../Resources/AttributeChangeLog.resource";
import { ModifierStoreResource } from "../Resources/ModifierStore.resource";
import type { ActiveModifierRecord } from "../Types/ActiveModifier.type";
import { createCellAttributeWriter } from "./AttributeWrites";
import {
  createCellAttributeReader,
  type CellAttributeReader,
} from "./CellAttributes";
import { settleCellsAfterRemoval } from "./ModifierRemovals";

type WithoutTarget<TEffect> = TEffect extends unknown
  ? Omit<TEffect, "target">
  : never;

/**
 * Effet sur des attributs : tout effet du contrat sauf ceux qui agissent sur
 * le monde. Sa cible relative est déjà résolue par l'appelant (`EffectSite`).
 */
export type AttributeEffect = WithoutTarget<
  Exclude<EffectDefinition, { type: "spawn-essence" }>
>;

/** Cellule à l'origine d'un effet. */
export interface EffectSource {
  readonly lifeId: string;
  readonly essenceId: EssenceId;
  readonly x: number;
  readonly y: number;
}

/** Qui applique l'effet, et pourquoi : passé explicitement, jamais deviné. */
export interface EffectContext {
  /** Règle qui déclenche l'effet : `lifecycle`, `weather`, `reproduction`… */
  readonly cause: string;
  /** Absente quand l'effet vient du monde et non d'une cellule. */
  readonly source?: EffectSource;
}

/** Où l'effet s'applique : une case, et la cellule que l'appelant y vise. */
export interface EffectSite {
  readonly x: number;
  readonly y: number;
  readonly entity?: EntityId;
}

/** Ce qu'un effet a réellement fait : la seule sortie du moteur. */
export interface EffectOutcome {
  readonly effect: AttributeEffect;
  readonly site: EffectSite;
  readonly context: EffectContext;
  /** Faux : rien n'a changé (case vide, hors grille, coup absorbé). */
  readonly applied: boolean;
  /**
   * Ce qui a été retenu : dégâts subis, soin reçu, valeur ajoutée à la base.
   * 0 pour un modificateur.
   */
  readonly magnitude: number;
  /** La cellule visée n'a plus de vie : à la règle de mort de l'appelant. */
  readonly lethal: boolean;
}

/**
 * Point d'entrée unique des conséquences sur les attributs. Toute règle de
 * jeu (cycle de vie, météo, reproduction) décrit ce qu'elle veut par un effet
 * et le remet ici : le moteur écrit les bases, pose et retire les
 * modificateurs, tient les invariants et note les changements.
 *
 * Les effets instantanés s'appliquent tout de suite. La pose et le retrait
 * d'un modificateur sont différés à la fin de la phase : un modificateur posé
 * pendant un pas de simulation agit à partir du suivant.
 */
export interface EffectApplier {
  apply(
    effect: AttributeEffect,
    site: EffectSite,
    context: EffectContext,
  ): EffectOutcome;
  /**
   * Les modificateurs innés de la cellule viennent de devenir actifs : ses
   * invariants sont rétablis.
   */
  refresh(entity: EntityId): void;
  /**
   * Cellules qu'un invariant a laissées sans vie depuis le dernier appel, et
   * qui le sont toujours : à la règle de mort de l'appelant.
   */
  takeDepleted(): ReadonlyArray<EntityId>;
}

export function createEffectApplier(
  world: World,
  commands: CommandBuffer,
  attributes: CellAttributeReader = createCellAttributeReader(world),
): EffectApplier {
  const writer = createCellAttributeWriter(world, attributes);
  const store = world.resources.get(ModifierStoreResource);
  const log = world.resources.get(AttributeChangeLogResource);
  const grid = world.resources.get(CellGridResource);

  const lifeIdOf = (entity: EntityId | undefined): string | undefined =>
    entity === undefined
      ? undefined
      : world.getComponent(entity, LifeIdentityComponentType)?.lifeId;

  /** Un changement différé peut trouver la cellule déjà disparue. */
  const isAlive = (entity: EntityId): boolean =>
    world.entities.exists(entity) &&
    world.getComponent(entity, VitalityComponentType) !== undefined;

  /** Seule définition de « sans vie », pour un effet comme pour un invariant. */
  const isDepleted = (entity: EntityId): boolean =>
    attributes.current(entity, "life") <= 0;

  return {
    apply(effect, site, context) {
      const outcome = (applied: boolean, magnitude = 0): EffectOutcome => ({
        effect,
        site,
        context,
        applied,
        magnitude,
        lethal:
          applied &&
          site.entity !== undefined &&
          effect.type !== "modifier:add" &&
          effect.type !== "modifier:remove" &&
          isDepleted(site.entity),
      });
      if (!grid.contains(site.x, site.y)) return outcome(false);

      switch (effect.type) {
        case "damage": {
          if (site.entity === undefined) return outcome(false);
          const damage = writer.applyDamage(site.entity, effect.amount);
          return outcome(damage > 0, damage);
        }
        case "heal": {
          if (site.entity === undefined) return outcome(false);
          const healed = writer.applyHeal(site.entity, effect.amount);
          return outcome(healed > 0, healed);
        }
        case "attribute:add": {
          if (site.entity === undefined) return outcome(false);
          const added = writer.addToBase(
            site.entity,
            effect.attribute,
            effect.value,
          );
          return outcome(added !== 0, added);
        }
        case "modifier:add": {
          const { source } = context;
          if (!source) {
            throw new Error("modifier:add needs the cell that places it");
          }
          const onCell = isCellAttributeId(effect.attribute);
          const targetLifeId = onCell ? lifeIdOf(site.entity) : undefined;
          if (onCell && targetLifeId === undefined) return outcome(false);
          const lifetime = effect.lifetime ?? { type: "while-source-alive" };
          const record: ActiveModifierRecord = {
            key: effect.key,
            attribute: effect.attribute,
            operation: effect.operation,
            value: effect.value,
            sourceLifeId: source.lifeId,
            sourceEssenceId: source.essenceId,
            sourceX: source.x,
            sourceY: source.y,
          };
          const placement = {
            expiresAfterCycle:
              lifetime.type === "cycles"
                ? world.resources.get(SimulationStepResource).cycle +
                  lifetime.duration
                : null,
            sourceLifeId:
              lifetime.type === "while-source-alive"
                ? source.lifeId
                : undefined,
          };
          commands.defer(() => {
            if (targetLifeId === undefined) {
              store.addAt(site.x, site.y, record, placement);
              return;
            }
            // Elle a pu mourir avant la fin de la phase : rien à poser.
            if (!isAlive(site.entity!)) return;
            store.addToCell(targetLifeId, record, placement);
            log.mark(site.entity!, effect.attribute);
            writer.settle(site.entity!);
          });
          return outcome(true);
        }
        case "modifier:remove": {
          const author =
            (effect.source ?? "self") === "self"
              ? context.source?.lifeId
              : undefined;
          if ((effect.source ?? "self") === "self" && author === undefined) {
            throw new Error("modifier:remove from self needs a source cell");
          }
          const targetLifeId = lifeIdOf(site.entity);
          commands.defer(() => {
            store.removeAt(site.x, site.y, effect.key, author);
            if (targetLifeId !== undefined) {
              settleCellsAfterRemoval(
                world,
                store.removeFromCell(targetLifeId, effect.key, author),
              );
            }
          });
          return outcome(true);
        }
      }
    },
    refresh(entity) {
      if (isAlive(entity)) writer.settle(entity);
    },
    takeDepleted() {
      // Le signal peut dater : la cellule a pu disparaître ou être soignée.
      return log
        .takeDepleted()
        .filter((entity) => isAlive(entity) && isDepleted(entity));
    },
  };
}
