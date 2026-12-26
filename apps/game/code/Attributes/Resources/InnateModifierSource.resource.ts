import type { ModifierDefinition } from "@/server/src/content/modifiers";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { World } from "../../Core/ECS/World";

/** Modificateurs innés d'une cellule, tous attributs confondus. */
export type InnateModifierReader = (
  entity: EntityId,
) => ReadonlyArray<Readonly<ModifierDefinition>>;

/**
 * D'où viennent les modificateurs innés d'une cellule. Le moteur d'attributs
 * ne connaît ni essences ni comportements : la feature qui les décrit fournit
 * cette source, et décide quand ils agissent (pas tant que la cellule pousse).
 */
export interface InnateModifierSource {
  /** Lecteur valable pour le cycle courant. */
  createReader(world: World): InnateModifierReader;
}

export const InnateModifierSourceResource =
  defineResource<InnateModifierSource>("attributes.innate-modifier-source");
