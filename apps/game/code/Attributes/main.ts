import type { World } from "../Core/ECS/World";
import {
  AttributeChangeLog,
  AttributeChangeLogResource,
} from "./Resources/AttributeChangeLog.resource";
import {
  ModifierStore,
  ModifierStoreResource,
} from "./Resources/ModifierStore.resource";

/**
 * La réplique du moteur Attribute + Effect + Modifier, côté client. Le
 * vocabulaire (table des attributs, agrégation, effets, modificateurs) est
 * dans `apps/server/src/content`, et ce qui change l'état (effets,
 * expiration, libération à la mort d'une cellule) dans
 * `apps/server/src/engine/attributes`. Ici :
 *
 * - `Utilities/CellAttributes` : seul chemin de lecture d'une valeur courante ;
 * - `Utilities/AttributeWrites` : seul chemin d'écriture d'une base reçue du
 *   serveur ;
 * - `Resources/ModifierStore` : les modificateurs actifs reçus ;
 * - `Resources/InnateModifierSource` : d'où viennent les modificateurs innés ;
 * - `Resources/AttributeChangeLog` : ce qui vient de changer, pour le rendu ;
 * - `Utilities/ModifierReplication` : ce que la réplique refait du magasin
 *   du serveur.
 *
 * La feature ne dépend que de Core, ne dessine rien et ne tue personne.
 */
export function installAttributeState(world: World): void {
  world.resources.add(ModifierStoreResource, new ModifierStore());
  world.resources.add(AttributeChangeLogResource, new AttributeChangeLog());
}

export { AttributeChangeLogResource };
export { ModifierStoreResource };
export {
  InnateModifierSourceResource,
  type InnateModifierReader,
  type InnateModifierSource,
} from "./Resources/InnateModifierSource.resource";
export type {
  ActiveModifierEntry,
  ActiveModifierRecord,
} from "@/server/src/content/activeModifiers";
export {
  createCellAttributeReader,
  type CellAttributeReader,
} from "./Utilities/CellAttributes";
export {
  restoreCellAttributeBases,
  type CellAttributeBases,
} from "./Utilities/AttributeWrites";
export {
  applyModifierChanges,
  restoreModifiers,
  type ModifierChanges,
} from "./Utilities/ModifierReplication";
