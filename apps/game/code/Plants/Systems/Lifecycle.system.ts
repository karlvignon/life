import type { EssenceId } from "@/shared/contracts/Essence";
import {
  CellChangeLogResource,
  CellCommandGatewayResource,
  CellGridResource,
  CellModifierStoreResource,
  CellRevisionResource,
  CellSpatialResource,
  GridPositionComponentType,
  LifeIdentityComponentType,
  LivingCellComponentType,
  OwnershipComponentType,
  ReproductionComponentType,
  RotationComponentType,
  SimulationCycleResource,
  VitalityComponentType,
  type CellChangeLog,
  type CellCommandGateway,
  type CellGridAccess,
  type CellModifierStore,
  type CellSpatialAccess,
} from "../../Core/Contracts/Cell.contract";
import type { CommandBuffer } from "../../Core/ECS/CommandBuffer";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import type { World } from "../../Core/ECS/World";
import { BehaviorSetComponentType } from "../Components/BehaviorSet.component";
import { EssenceRefComponentType } from "../Components/EssenceRef.component";
import {
  LifecycleStateComponentType,
  NewbornComponentType,
} from "../Components/LifecycleState.component";
import type { BehaviorDefinition } from "../Definitions/BehaviorDefinition";
import { createInitialCellState } from "../Definitions/EssenceDefinition";
import {
  BehaviorCatalogResource,
  type BehaviorCatalog,
} from "../Resources/BehaviorCatalog.resource";
import {
  EssenceCatalogResource,
  type EssenceCatalog,
} from "../Resources/EssenceCatalog.resource";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipeline.resource";
import { inheritBehaviorInstances } from "../Utilities/EvolutionAlgorithms";
import {
  collectHookEffects,
  isLifecycleDefinition,
  type LifecycleCell,
  type LifecycleEffect,
  type LifecycleHookPhase,
} from "../Utilities/LifecycleEffects";

/**
 * Exécute les hooks de cycle de vie puis applique leurs effets.
 *
 * - Hooks de naissance : à chaque frame, pour les entités marquées Newborn.
 * - Hooks de cycle et de mort : uniquement pendant un pas de simulation.
 *
 * Les effets sont résolus en cascade : une cellule tuée par des dégâts
 * déclenche immédiatement ses propres hooks de mort.
 */
export class LifecycleSystem implements System {
  readonly name = "plants.lifecycle";
  readonly phase = SystemPhase.Simulation;
  readonly after = ["plants.weather-effects"];
  readonly reads = [
    EvolutionPipelineResource,
    EssenceCatalogResource,
    BehaviorCatalogResource,
    CellGridResource,
    CellSpatialResource,
    CellCommandGatewayResource,
    SimulationCycleResource,
    LifecycleStateComponentType,
    NewbornComponentType,
  ];
  readonly writes = [
    VitalityComponentType,
    ReproductionComponentType,
    NewbornComponentType,
    CellModifierStoreResource,
    CellRevisionResource,
    CellChangeLogResource,
  ];

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const pipeline = world.resources.get(EvolutionPipelineResource);
    const newborns = [...world.query(NewbornComponentType)].map(
      ([entity]) => entity,
    );
    if (!pipeline.stepActive && newborns.length === 0) return;

    const resolution = new LifecycleResolution(world, commands);

    if (pipeline.stepActive) {
      // Seules les cellules déjà vivantes au début du cycle reçoivent
      // onCycle : les naissances de ce pas attendent le cycle suivant.
      const cycle = world.resources.get(SimulationCycleResource).current;
      const cycleSources: LifecycleCell[] = [];
      for (const [entity, , lifecycle] of world.query(
        LivingCellComponentType,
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
      commands.removeComponent(entity, NewbornComponentType);
      if (resolution.isDead(entity)) continue;
      if (!resolution.hasLifecycleBehaviors(entity)) continue;
      const cell = readLifecycleCell(world, entity);
      if (cell) resolution.enqueueHooks("birth", cell);
    }
    resolution.drain();

    if (pipeline.stepActive) {
      for (const entity of pipeline.dying) resolution.kill(entity);
      pipeline.dying.clear();
      resolution.drain();
    }

    resolution.finish();
  }
}

class LifecycleResolution {
  private readonly cycle: number;
  private readonly essences: EssenceCatalog;
  private readonly behaviors: BehaviorCatalog;
  private readonly grid: CellGridAccess;
  private readonly spatial: CellSpatialAccess;
  private readonly gateway: CellCommandGateway;
  private readonly modifiers: CellModifierStore;
  private readonly changeLog: CellChangeLog;
  private readonly queue: LifecycleEffect[] = [];
  private readonly dead = new Set<EntityId>();
  private cursor = 0;
  private stateChanged = false;

  constructor(
    private readonly world: World,
    private readonly commands: CommandBuffer,
  ) {
    this.cycle = world.resources.get(SimulationCycleResource).current;
    this.essences = world.resources.get(EssenceCatalogResource);
    this.behaviors = world.resources.get(BehaviorCatalogResource);
    this.grid = world.resources.get(CellGridResource);
    this.spatial = world.resources.get(CellSpatialResource);
    this.gateway = world.resources.get(CellCommandGatewayResource);
    this.modifiers = world.resources.get(CellModifierStoreResource);
    this.changeLog = world.resources.get(CellChangeLogResource);
  }

  isDead(entity: EntityId): boolean {
    return this.dead.has(entity);
  }

  hasLifecycleBehaviors(entity: EntityId): boolean {
    const essence = this.world.getComponent(entity, EssenceRefComponentType);
    const behaviorSet = this.world.getComponent(
      entity,
      BehaviorSetComponentType,
    );
    if (!essence || !behaviorSet) return false;
    return (
      this.essences.get(essence.essenceId).lifecycleBehaviorIds.length > 0 ||
      behaviorSet.behaviors.some(
        ({ behaviorId }) =>
          this.behaviors.has(behaviorId) &&
          isLifecycleDefinition(this.behaviors.get(behaviorId)),
      )
    );
  }

  enqueueHooks(phase: LifecycleHookPhase, cell: LifecycleCell): void {
    const effects = collectHookEffects(
      phase,
      this.definitionsOf(cell),
      cell,
      this.cycle,
      this.essenceAt,
    );
    for (const effect of effects) this.queue.push(effect);
  }

  /** Exécute les hooks de mort de l'entité puis planifie sa destruction. */
  kill(entity: EntityId): void {
    if (this.dead.has(entity) || !this.world.entities.exists(entity)) return;
    const cell = readLifecycleCell(this.world, entity);
    this.dead.add(entity);
    if (cell) this.enqueueHooks("death", cell);
    // Libère immédiatement la case dans l'index spatial.
    this.gateway.despawn(this.world, this.commands, entity);
  }

  drain(): void {
    const budget = Math.max(1_000, this.grid.width * this.grid.height * 20);
    while (this.cursor < this.queue.length) {
      if (this.cursor >= budget) {
        throw new Error("lifecycle effect cascade exceeded its safety budget");
      }
      this.resolve(this.queue[this.cursor++]);
    }
  }

  finish(): void {
    if (!this.stateChanged) return;
    this.commands.defer(() =>
      this.world.resources.get(CellRevisionResource).increment(),
    );
  }

  private readonly essenceAt = (
    x: number,
    y: number,
  ): EssenceId | undefined => {
    const entity = this.livingEntityAt(x, y);
    return entity === undefined
      ? undefined
      : this.world.getComponent(entity, EssenceRefComponentType)?.essenceId;
  };

  private definitionsOf(
    cell: LifecycleCell,
  ): ReadonlyArray<Readonly<BehaviorDefinition>> {
    return [
      ...this.essences
        .get(cell.essenceId)
        .lifecycleBehaviorIds.map((id) => this.behaviors.get(id)),
      ...cell.behaviors.flatMap(({ behaviorId }) =>
        this.behaviors.has(behaviorId) ? [this.behaviors.get(behaviorId)] : [],
      ),
    ];
  }

  /** Entité matérialisée (ni réservée, ni déjà morte) occupant la case. */
  private livingEntityAt(x: number, y: number): EntityId | undefined {
    if (!this.grid.contains(x, y)) return undefined;
    const entity = this.spatial.getAt(x, y, this.grid.width);
    return entity !== undefined &&
      this.world.entities.exists(entity) &&
      !this.dead.has(entity)
      ? entity
      : undefined;
  }

  private resolve(effect: LifecycleEffect): void {
    switch (effect.kind) {
      case "spawn-cell":
        this.resolveSpawn(effect);
        return;
      case "add-environment-modifier": {
        if (!this.grid.contains(effect.x, effect.y)) return;
        if (effect.whileSourceAlive && this.dead.has(effect.source.entityId))
          return;
        const index = effect.y * this.grid.width + effect.x;
        this.commands.defer(() =>
          this.modifiers.add(
            index,
            {
              key: effect.key,
              property: effect.property,
              mode: effect.mode,
              value: effect.value,
              sourceLifeId: effect.source.lifeId,
              sourceEssenceId: effect.source.essenceId,
              sourceX: effect.source.x,
              sourceY: effect.source.y,
            },
            {
              expiresAfterCycle: effect.expiresAfterCycle,
              sourceLifeId: effect.whileSourceAlive
                ? effect.source.lifeId
                : undefined,
            },
          ),
        );
        this.stateChanged = true;
        return;
      }
      case "remove-environment-modifier": {
        if (!this.grid.contains(effect.x, effect.y)) return;
        const index = effect.y * this.grid.width + effect.x;
        this.commands.defer(() =>
          this.modifiers.remove(index, effect.key, effect.sourceLifeId),
        );
        this.stateChanged = true;
        return;
      }
      case "damage-cell":
      case "heal-cell":
      case "add-cell-state":
        this.resolveCellState(effect);
        return;
    }
  }

  private resolveSpawn(
    effect: Extract<LifecycleEffect, { kind: "spawn-cell" }>,
  ): void {
    if (!this.grid.contains(effect.x, effect.y)) return;
    const occupant = this.spatial.getAt(effect.x, effect.y, this.grid.width);
    if (occupant !== undefined) {
      // Une naissance encore réservée dans ce pas ne peut pas être remplacée.
      if (
        effect.collision === "if-empty" ||
        !this.world.entities.exists(occupant)
      )
        return;
      this.kill(occupant);
    }
    const initial = createInitialCellState(this.essences.get(effect.essenceId));
    this.gateway.spawn(this.world, this.commands, {
      x: effect.x,
      y: effect.y,
      essenceId: effect.essenceId,
      life: initial.life,
      maximumLife: initial.maximumLife,
      reproductionPoints: initial.reproductionPoints,
      playerId: effect.source.playerId,
      teamId: effect.source.teamId,
      rotationDegrees: effect.source.rotationDegrees,
      behaviors: effect.inheritSourceBehaviors
        ? inheritBehaviorInstances(effect.source.behaviors)
        : [],
      lifecycleCause: "hook",
    });
  }

  private resolveCellState(
    effect: Extract<
      LifecycleEffect,
      { kind: "damage-cell" | "heal-cell" | "add-cell-state" }
    >,
  ): void {
    const entity = this.livingEntityAt(effect.x, effect.y);
    if (entity === undefined) return;

    if (
      effect.kind === "add-cell-state" &&
      effect.property === "reproductionPoints"
    ) {
      const reproduction = this.world.requireComponent(
        entity,
        ReproductionComponentType,
      );
      reproduction.points += effect.value;
      this.stateChanged = true;
      return;
    }

    const vitality = this.world.requireComponent(entity, VitalityComponentType);
    if (effect.kind === "damage-cell") {
      vitality.life -= effect.amount;
    } else if (effect.kind === "heal-cell") {
      vitality.life += Math.max(
        0,
        Math.min(effect.amount, vitality.maximumLife - vitality.life),
      );
    } else if (effect.property === "maximumLife") {
      vitality.maximumLife += effect.value;
    } else {
      vitality.life += effect.value;
    }
    this.stateChanged = true;
    // La jauge de vie de la case doit être redessinée.
    this.changeLog.push({
      x: effect.x,
      y: effect.y,
      alive: true,
      essenceId: this.world.requireComponent(entity, EssenceRefComponentType)
        .essenceId,
    });
    if (vitality.life <= 0) this.kill(entity);
  }
}

function readLifecycleCell(
  world: World,
  entity: EntityId,
): LifecycleCell | null {
  const position = world.getComponent(entity, GridPositionComponentType);
  const essence = world.getComponent(entity, EssenceRefComponentType);
  const ownership = world.getComponent(entity, OwnershipComponentType);
  const rotation = world.getComponent(entity, RotationComponentType);
  const identity = world.getComponent(entity, LifeIdentityComponentType);
  const behaviorSet = world.getComponent(entity, BehaviorSetComponentType);
  if (
    !position ||
    !essence ||
    !ownership ||
    !rotation ||
    !identity ||
    !behaviorSet
  ) {
    return null;
  }
  return {
    entityId: entity,
    x: position.x,
    y: position.y,
    essenceId: essence.essenceId,
    playerId: ownership.playerId,
    teamId: ownership.teamId,
    rotationDegrees: rotation.degrees,
    lifeId: identity.lifeId,
    behaviors: behaviorSet.behaviors,
  };
}
