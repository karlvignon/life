import { LifeIdentityComponentType } from "../Core/Contracts/Cell.contract";
import type { World } from "../Core/ECS/World";
import { installSimulationStep } from "../Core/Systems/SimulationStep.system";
import type { GameRuntime } from "../Core/Runtime/GameRuntime";
import {
  AttributeChangeLog,
  AttributeChangeLogResource,
} from "./Resources/AttributeChangeLog.resource";
import {
  ModifierStore,
  ModifierStoreResource,
} from "./Resources/ModifierStore.resource";
import { ModifierExpirationSystem } from "./Systems/ModifierExpiration.system";
import { releaseCellModifiers } from "./Utilities/ModifierRemovals";

/**
 * Moteur Attribute + Effect + Modifier côté jeu. Le vocabulaire (table des
 * attributs, agrégation, effets, calcul des dégâts, validation) est dans
 * `apps/shared/contracts`, écrit pour être lu aussi par un serveur ; ce dossier contient tout
 * le reste :
 *
 * - `Utilities/EffectApplication` : point d'entrée unique des conséquences.
 *   Une règle de jeu décrit un effet et le remet ici ;
 * - `Utilities/CellAttributes` : seul chemin de lecture d'une valeur courante ;
 * - `Utilities/AttributeWrites` : seul chemin d'écriture d'une base, interne
 *   au moteur, garant des invariants (`life ≤ maximumLife`, bornes) ;
 * - `Resources/ModifierStore` : les modificateurs actifs et leur règle
 *   d'empilement, seul état durable du moteur ;
 * - `Resources/InnateModifierSource` : d'où viennent les modificateurs innés ;
 * - `Resources/AttributeChangeLog` : ce qui vient de changer, pour le rendu et
 *   la règle de mort ;
 * - `Systems/ModifierExpiration` : retrait des modificateurs échus ;
 * - un observateur de retrait : la mort d'une cellule libère ses
 *   modificateurs, sans que la feature qui la tue ait à le demander.
 *
 * Le moteur ne dépend que de Core. Il ne dessine rien et ne tue personne :
 * ce qui déclenche un effet (cycle de vie, météo, reproduction), ce qui fait
 * mourir une cellule et ce qui affiche une valeur restent dans leur feature.
 */
export function installAttributeResources(world: World): void {
  world.resources.add(ModifierStoreResource, new ModifierStore());
  world.resources.add(AttributeChangeLogResource, new AttributeChangeLog());
  // Une cellule qui disparaît emporte les modificateurs liés à sa vie, où
  // qu'ils soient posés, et ceux qu'elle portait. Le moteur s'en charge
  // seul : qui fait mourir une cellule n'a pas à connaître son magasin.
  world.observeRemoved(LifeIdentityComponentType, (_entity, { lifeId }) => {
    releaseCellModifiers(world, lifeId);
  });
}

/**
 * Installe le moteur et l'expiration des modificateurs. L'expiration se
 * compte en cycles : elle suit le pas de simulation de Core.
 */
export function registerAttributesFeature(runtime: GameRuntime): void {
  installAttributeResources(runtime.world);
  installSimulationStep(runtime);
  runtime.addSystem(new ModifierExpirationSystem());
}

/**
 * Remet le moteur à zéro : plus aucun modificateur, même permanent, et plus
 * aucun changement en attente. Pour une carte vidée ou une partie relancée.
 */
export function clearAttributes(world: World): void {
  world.resources.get(ModifierStoreResource).clear();
  world.resources.get(AttributeChangeLogResource).clear();
}

export { AttributeChangeLogResource };
export { ModifierStoreResource };
export { ModifierExpirationSystem };
export {
  InnateModifierSourceResource,
  type InnateModifierReader,
  type InnateModifierSource,
} from "./Resources/InnateModifierSource.resource";
export type {
  ActiveModifierEntry,
  ActiveModifierRecord,
} from "./Types/ActiveModifier.type";
export {
  createCellAttributeReader,
  type CellAttributeReader,
} from "./Utilities/CellAttributes";
export {
  createEffectApplier,
  type AttributeEffect,
  type EffectApplier,
  type EffectContext,
  type EffectOutcome,
  type EffectSite,
  type EffectSource,
} from "./Utilities/EffectApplication";
