import { PlantsBalanceResource } from "../../Plants/Resources/PlantsBalance.resource";
import { AttributeChangeLogResource } from "../../Attributes/main";
import {
  CellCommandGatewayResource,
  CellGridResource,
  CellRevisionResource,
  CellSpatialResource,
  LivingCellTag,
} from "../../Core/Contracts/Cell.contract";
import {
  simulationStepActive,
  SimulationStepResource,
} from "../../Core/Contracts/Simulation.contract";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import { PLANTS_SYSTEMS } from "../SystemNames";
import {
  DyingTag,
  LifecycleStateComponentType,
  NewbornTag,
} from "../Components/LifecycleState.component";
import { BehaviorCatalogResource } from "../Resources/BehaviorCatalog.resource";
import { EssenceCatalogResource } from "../Resources/EssenceCatalog.resource";
import { type LifecycleCell } from "../Behaviors/Lifecycle/LifecycleEffects";
import {
  LifecycleResolution,
  readLifecycleCell,
} from "../Behaviors/Lifecycle/LifecycleResolution";

/**
 * Exécute les hooks de cycle de vie puis applique leurs effets.
 *
 * - Hooks de naissance : à chaque frame, pour les entités marquées Newborn.
 * - Hooks de cycle et de mort : uniquement pendant un pas de simulation.
 *
 * Une cellule qui pousse encore n'a aucun effet : ses hooks de cycle et de
 * mort sont ignorés, et ses hooks de naissance attendent sa taille adulte.
 *
 * Les effets sont résolus en cascade : une cellule tuée par des dégâts
 * déclenche immédiatement ses propres hooks de mort.
 *
 * Ce système est la seule règle de mort par manque de vie : il tue la cellule
 * qu'un effet laisse sans vie, celles que la météo lui remet, et celles qu'un
 * invariant d'attribut a vidées (vie maximale tombée à zéro).
 */
export class LifecycleSystem implements System {
  readonly name = PLANTS_SYSTEMS.lifecycle;
  readonly phase = SystemPhase.Simulation;
  readonly after = [PLANTS_SYSTEMS.weatherEffects] as const;
  // Les condamnations de la météo sont des tags : il faut qu'elles soient
  // posées pour que ce système les voie.
  readonly flushCommandsBefore = true;
  readonly reads = [
    EssenceCatalogResource,
    BehaviorCatalogResource,
    CellGridResource,
    CellSpatialResource,
    SimulationStepResource,
    PlantsBalanceResource,
    LifecycleStateComponentType,
    NewbornTag,
    DyingTag,
  ];
  readonly writes = [
    NewbornTag,
    // Vitalité, reproduction et modificateurs ne changent que par effets :
    // la façade des effets le déclare pour eux.
    AttributeChangeLogResource,
    CellRevisionResource,
    CellCommandGatewayResource,
  ];

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const stepActive = simulationStepActive(world);
    const newborns = [...world.query(NewbornTag)].map(([entity]) => entity);
    const depleted = world.resources.get(AttributeChangeLogResource);
    if (!stepActive && newborns.length === 0 && depleted.depletedCount === 0) {
      return;
    }

    const resolution = new LifecycleResolution(world, commands);

    if (stepActive) {
      // Seules les cellules déjà vivantes au début du cycle reçoivent
      // onCycle : les naissances de ce pas attendent le cycle suivant.
      const cycle = world.resources.get(SimulationStepResource).cycle;
      const cycleSources: LifecycleCell[] = [];
      for (const [entity, , lifecycle] of world.query(
        LivingCellTag,
        LifecycleStateComponentType,
      )) {
        if (lifecycle.bornAtCycle >= cycle) continue;
        if (!resolution.hasLifecycleBehaviors(entity)) continue;
        const cell = readLifecycleCell(world, entity);
        if (cell) cycleSources.push(cell);
      }
      for (const cell of cycleSources) resolution.enqueueHooks("cycle", cell);
      resolution.drain();
    }

    for (const entity of newborns) {
      if (!resolution.isDead(entity)) {
        // Née adulte : ses modificateurs innés agissent déjà. Celle qui
        // pousse est reprise par GrowthSystem à sa taille adulte.
        if (resolution.isActive(entity)) resolution.refresh(entity);
        if (resolution.hasLifecycleBehaviors(entity)) {
          // Tant qu'elle pousse, la cellule garde son marqueur : ses effets
          // de naissance se déclenchent quand elle atteint sa taille adulte.
          if (!resolution.isActive(entity)) continue;
          const cell = readLifecycleCell(world, entity);
          if (cell) resolution.enqueueHooks("birth", cell);
        }
      }
      commands.removeComponent(entity, NewbornTag);
    }
    resolution.drain();

    if (stepActive) {
      // Condamnées par l'évolution ou la météo : leurs effets de mort
      // s'exécutent ici, puis elles sont détruites avec leur tag.
      for (const [entity] of world.query(DyingTag)) resolution.kill(entity);
      resolution.drain();
    }

    resolution.killDepleted();
    resolution.drain();

    resolution.finish();
  }
}
