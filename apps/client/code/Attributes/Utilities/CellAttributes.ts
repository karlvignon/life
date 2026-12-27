import {
  isModifiableAttributeId,
  isTileAttributeId,
  tileAttributeBase,
  type AttributeId,
  type TileAttributeId,
} from "@/shared/content/attributes";
import {
  aggregateAttribute,
  type ModifierDefinition,
} from "@/shared/content/modifiers";
import {
  GridPositionComponentType,
  LifeIdentityComponentType,
  ReproductionComponentType,
  VitalityComponentType,
} from "../../Core/Contracts/Cell.contract";
import { WeatherSnapshotResource } from "../../Core/Contracts/Weather.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";
import { InnateModifierSourceResource } from "../Resources/InnateModifierSource.resource";
import { ModifierStoreResource } from "../Resources/ModifierStore.resource";

/** La météo d'un monde qui n'en a pas encore reçu. */
const NO_WEATHER = Object.freeze({ windStrength: 0, degrees: 0 });

/**
 * Seul chemin de lecture des attributs : toute règle qui a besoin d'une
 * valeur « modificateurs appliqués » passe par ce lecteur.
 */
export interface CellAttributeReader {
  /**
   * Valeur courante d'un attribut de la cellule, ou de sa case pour un
   * attribut de case.
   */
  current(entity: EntityId, attribute: AttributeId): number;
  /** Valeur courante d'un attribut de case, cellule ou non. */
  currentAt(x: number, y: number, attribute: TileAttributeId): number;
  /**
   * Modificateurs innés de la cellule, tous attributs confondus : aucun tant
   * qu'elle pousse.
   */
  innateOf(entity: EntityId): ReadonlyArray<Readonly<ModifierDefinition>>;
  /** Modificateurs qui s'appliquent à cet attribut de la cellule. */
  modifiersOf(
    entity: EntityId,
    attribute: AttributeId,
  ): ReadonlyArray<Readonly<ModifierDefinition>>;
}

/**
 * Lecteur des attributs pour le cycle courant. Les modificateurs d'une cellule
 * viennent de deux origines :
 *
 * - innés : fournis par `InnateModifierSourceResource` (comportements de son
 *   essence et les siens), sans effet tant qu'elle pousse ;
 * - actifs : posés par un effet, sur elle pour un attribut de cellule, sur sa
 *   case pour un attribut de case.
 *
 * Une ressource (`life`, `reproductionPoints`) ne reçoit aucun modificateur :
 * sa valeur courante est sa base. Sans météo publiée (simulation isolée), la
 * base d'un attribut de case vaut 0.
 */
export function createCellAttributeReader(world: World): CellAttributeReader {
  const store = world.resources.get(ModifierStoreResource);
  const innateOf = world.resources
    .get(InnateModifierSourceResource)
    .createReader(world);

  const modifiersOf = (
    entity: EntityId,
    attribute: AttributeId,
  ): Array<Readonly<ModifierDefinition>> => {
    if (!isModifiableAttributeId(attribute)) return [];
    if (isTileAttributeId(attribute)) {
      const position = world.getComponent(entity, GridPositionComponentType);
      return position
        ? store
            .getAt(position.x, position.y)
            .filter((modifier) => modifier.attribute === attribute)
        : [];
    }
    const identity = world.getComponent(entity, LifeIdentityComponentType);
    return [
      ...innateOf(entity),
      ...(identity ? store.getForCell(identity.lifeId) : []),
    ].filter((modifier) => modifier.attribute === attribute);
  };

  const baseOf = (entity: EntityId, attribute: AttributeId): number => {
    switch (attribute) {
      case "life":
        return world.requireComponent(entity, VitalityComponentType).life;
      case "maximumLife":
        return world.requireComponent(entity, VitalityComponentType)
          .maximumLife;
      case "reproductionPoints":
        return world.requireComponent(entity, ReproductionComponentType).points;
      case "damageResistance":
      case "seedRange":
        return 0;
      case "degrees":
      case "windStrength":
      case "guard":
      case "silence":
        return tileBaseOf(attribute);
    }
  };

  /** Seule la météo donne une base à une case ; sans météo reçue, 0. */
  const tileBaseOf = (attribute: TileAttributeId): number =>
    tileAttributeBase(
      attribute,
      world.resources.tryGet(WeatherSnapshotResource) ?? NO_WEATHER,
    );

  return {
    current: (entity, attribute) =>
      isModifiableAttributeId(attribute)
        ? aggregateAttribute(
            attribute,
            baseOf(entity, attribute),
            modifiersOf(entity, attribute),
          )
        : baseOf(entity, attribute),
    currentAt: (x, y, attribute) =>
      aggregateAttribute(attribute, tileBaseOf(attribute), store.getAt(x, y)),
    innateOf,
    modifiersOf,
  };
}
