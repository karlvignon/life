import type { EssenceId } from "@/shared/contracts/Essence";
import type { CellEffectCommand } from "../../Core/Contracts/CellEffectCommand";
import {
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
} from "../../Core/Contracts/Cell.contract";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { System } from "../../Core/ECS/System";
import { SystemPhase } from "../../Core/ECS/System";
import {
  BehaviorSetComponentType,
  type BehaviorInstance,
} from "../Components/BehaviorSetComponent";
import { EssenceRefComponentType } from "../Components/EssenceRefComponent";
import { LifecycleStateComponentType } from "../Components/LifecycleStateComponent";
import type {
  BehaviorDefinition,
  LifecycleEffectDefinition,
} from "../Definitions/BehaviorDefinition";
import { createInitialCellState } from "../Definitions/EssenceDefinition";
import { BehaviorCatalogResource } from "../Resources/BehaviorCatalogResource";
import { EssenceCatalogResource } from "../Resources/EssenceCatalogResource";
import { EvolutionPipelineResource } from "../Resources/EvolutionPipelineResource";

interface LifecycleCell {
  readonly entityId: EntityId;
  readonly x: number;
  readonly y: number;
  readonly essenceId: EssenceId;
  readonly playerId: string;
  readonly teamId: string;
  readonly rotationDegrees: number;
  readonly lifeId: string;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
  readonly bornAtCycle: number;
  readonly events: ReadonlyArray<{
    readonly type: string;
    readonly cycle: number;
  }>;
}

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
    CellModifierStoreResource,
    SimulationCycleResource,
  ];
  readonly writes = [
    LifecycleStateComponentType,
    VitalityComponentType,
    ReproductionComponentType,
    CellModifierStoreResource,
    CellRevisionResource,
  ];

  execute({ world, commands }: Parameters<System["execute"]>[0]): void {
    const cycle = world.resources.get(SimulationCycleResource).current;
    const essences = world.resources.get(EssenceCatalogResource);
    const behaviorCatalog = world.resources.get(BehaviorCatalogResource);
    const grid = world.resources.get(CellGridResource);
    const spatial = world.resources.get(CellSpatialResource);
    const gateway = world.resources.get(CellCommandGatewayResource);
    const modifierStore = world.resources.get(CellModifierStoreResource);
    const cells: LifecycleCell[] = [
      ...world.query(
        LivingCellComponentType,
        GridPositionComponentType,
        EssenceRefComponentType,
        OwnershipComponentType,
        RotationComponentType,
        LifeIdentityComponentType,
        BehaviorSetComponentType,
        LifecycleStateComponentType,
      ),
    ].map(
      ([
        entityId,
        ,
        position,
        essence,
        ownership,
        rotation,
        identity,
        behaviors,
        lifecycle,
      ]) => ({
        entityId,
        x: position.x,
        y: position.y,
        essenceId: essence.essenceId,
        playerId: ownership.playerId,
        teamId: ownership.teamId,
        rotationDegrees: rotation.degrees,
        lifeId: identity.lifeId,
        behaviors: behaviors.behaviors,
        bornAtCycle: lifecycle.bornAtCycle,
        events: lifecycle.events,
      }),
    );
    const byPosition = new Map(
      cells.map((cell) => [`${cell.x},${cell.y}`, cell]),
    );
    const pipeline = world.resources.get(EvolutionPipelineResource);
    const effectCommands: CellEffectCommand[] = [];
    const dyingEntities: EntityId[] = [];

    for (const cell of cells) {
      const essence = essences.get(cell.essenceId);
      const definitions = [
        ...essence.lifecycleBehaviorIds.map((id) => behaviorCatalog.get(id)),
        ...cell.behaviors.flatMap(({ behaviorId }) =>
          behaviorCatalog.has(behaviorId)
            ? [behaviorCatalog.get(behaviorId)]
            : [],
        ),
      ];
      for (const event of cell.events) {
        if (event.type === "CellBorn") {
          effectCommands.push(
            ...runLifecycleHandlers(
              "birth",
              definitions,
              cell,
              cycle,
              byPosition,
            ),
          );
        }
      }
      effectCommands.push(
        ...runLifecycleHandlers("cycle", definitions, cell, cycle, byPosition),
      );
      if (pipeline.dyingEntityIds.has(cell.entityId)) {
        effectCommands.push(
          ...runLifecycleHandlers(
            "death",
            definitions,
            cell,
            cycle,
            byPosition,
          ),
        );
        dyingEntities.push(cell.entityId);
      }
      if (!pipeline.dyingEntityIds.has(cell.entityId)) {
        commands.addComponent(
          cell.entityId,
          LifecycleStateComponentType,
          Object.freeze({
            bornAtCycle: cell.bornAtCycle,
            events: Object.freeze([]),
          }),
        );
      }
    }

    const vitality = new Map<EntityId, { life: number; maximumLife: number }>();
    const reproduction = new Map<EntityId, { points: number }>();
    const getEntity = (x: number, y: number) =>
      grid.contains(x, y) ? spatial.getAt(x, y, grid.width) : undefined;

    for (const effect of effectCommands) {
      const entity = getEntity(effect.x, effect.y);
      if (effect.kind === "spawn-cell") {
        if (entity !== undefined && effect.collision === "if-empty") continue;
        if (entity !== undefined) gateway.despawn(world, commands, entity);
        const source = cells.find(
          ({ lifeId }) => lifeId === effect.sourceLifeId,
        );
        if (!source) continue;
        const definition = essences.get(effect.essenceId);
        const initial = createInitialCellState(definition);
        gateway.spawn(world, commands, {
          x: effect.x,
          y: effect.y,
          essenceId: effect.essenceId,
          life: initial.life,
          maximumLife: initial.maximumLife,
          reproductionPoints: initial.reproductionPoints,
          playerId: source.playerId,
          teamId: source.teamId,
          rotationDegrees: source.rotationDegrees,
          behaviors: effect.inheritSourceBehaviors
            ? source.behaviors.filter(
                ({ inheritanceRemaining }) => inheritanceRemaining !== 0,
              )
            : [],
          lifecycleCause: "hook",
        });
        continue;
      }
      if (
        effect.kind === "add-environment-modifier" ||
        effect.kind === "remove-environment-modifier"
      ) {
        if (!grid.contains(effect.x, effect.y)) continue;
        const index = effect.y * grid.width + effect.x;
        if (effect.kind === "add-environment-modifier") {
          commands.defer(() =>
            modifierStore.add(
              index,
              {
                key: effect.key,
                property: effect.property,
                mode: effect.mode,
                value: effect.value,
                sourceLifeId: effect.sourceLifeId,
              },
              {
                expiresAfterCycle: effect.expiresAfterCycle,
                sourceLifeId: effect.sourceLifeId,
              },
            ),
          );
        } else {
          commands.defer(() =>
            modifierStore.remove(index, effect.key, effect.sourceLifeId),
          );
        }
        continue;
      }
      if (entity === undefined) continue;
      if (
        effect.kind === "damage-cell" ||
        effect.kind === "heal-cell" ||
        (effect.kind === "add-cell-state" &&
          effect.property !== "reproductionPoints")
      ) {
        const current =
          vitality.get(entity) ??
          world.requireComponent(entity, VitalityComponentType);
        const delta =
          effect.kind === "damage-cell"
            ? -effect.amount
            : effect.kind === "heal-cell"
              ? effect.amount
              : effect.value;
        const property =
          effect.kind === "add-cell-state" ? effect.property : "life";
        vitality.set(entity, {
          life: property === "life" ? current.life + delta : current.life,
          maximumLife:
            property === "maximumLife"
              ? current.maximumLife + delta
              : current.maximumLife,
        });
      } else if (effect.kind === "add-cell-state") {
        const current =
          reproduction.get(entity) ??
          world.requireComponent(entity, ReproductionComponentType);
        reproduction.set(entity, { points: current.points + effect.value });
      }
    }
    const dyingLifeIds = new Set(
      cells
        .filter(({ entityId }) => pipeline.dyingEntityIds.has(entityId))
        .map(({ lifeId }) => lifeId),
    );
    for (const lifeId of dyingLifeIds) {
      commands.defer(() => modifierStore.removeSource(lifeId));
    }
    for (const [entity, component] of vitality)
      commands.addComponent(entity, VitalityComponentType, component);
    for (const [entity, component] of reproduction)
      commands.addComponent(entity, ReproductionComponentType, component);
    for (const entity of dyingEntities)
      gateway.despawn(world, commands, entity);
    if (
      vitality.size > 0 ||
      reproduction.size > 0 ||
      effectCommands.some(
        ({ kind }) =>
          kind === "add-environment-modifier" ||
          kind === "remove-environment-modifier",
      )
    ) {
      commands.defer(() =>
        world.resources.get(CellRevisionResource).increment(),
      );
    }
  }
}

export function runLifecycleHandlers(
  phase: "birth" | "cycle" | "death",
  definitions: ReadonlyArray<Readonly<BehaviorDefinition>>,
  source: LifecycleCell,
  cycle: number,
  cells: ReadonlyMap<string, LifecycleCell>,
): CellEffectCommand[] {
  const commands: CellEffectCommand[] = [];
  for (const definition of definitions) {
    if (definition.kind === "lifecycle.effects") {
      const effects =
        phase === "birth"
          ? (definition.onBirth ?? [])
          : phase === "death"
            ? (definition.onDeath ?? [])
            : definition.onCycle && cycle % definition.onCycle.every === 0
              ? definition.onCycle.effects
              : [];
      commands.push(
        ...effects.map((effect) => effectToCommand(effect, source, cycle)),
      );
    }
    if (
      phase === "cycle" &&
      definition.kind === "lifecycle.formation-heal" &&
      cycle % definition.every === 0 &&
      definition.requiredNeighbors.every((offset) => {
        const neighbor = cells.get(
          `${source.x + offset.x},${source.y + offset.y}`,
        );
        return (
          !!neighbor &&
          (!definition.requiredEssenceId ||
            neighbor.essenceId === definition.requiredEssenceId)
        );
      })
    ) {
      commands.push({
        kind: "heal-cell",
        x: source.x + definition.target.x,
        y: source.y + definition.target.y,
        amount: definition.amount,
      });
    }
  }
  return commands;
}

function effectToCommand(
  effect: LifecycleEffectDefinition,
  source: LifecycleCell,
  cycle: number,
): CellEffectCommand {
  const target = rotate(effect.target, source.rotationDegrees);
  const position = { x: source.x + target.x, y: source.y + target.y };
  switch (effect.type) {
    case "spawn-essence":
      return {
        kind: "spawn-cell",
        ...position,
        essenceId: effect.essenceId,
        playerId: source.playerId,
        sourceLifeId: source.lifeId,
        collision: effect.collision ?? "if-empty",
        inheritSourceBehaviors: effect.inheritSourceBehaviors ?? false,
      };
    case "damage":
      return { kind: "damage-cell", ...position, amount: effect.amount };
    case "heal":
      return { kind: "heal-cell", ...position, amount: effect.amount };
    case "cell-state:add":
      return {
        kind: "add-cell-state",
        ...position,
        property: effect.property,
        value: effect.value,
      };
    case "modifier:add":
      return {
        kind: "add-environment-modifier",
        ...position,
        key: effect.key,
        property: effect.property,
        mode: effect.mode,
        value: effect.value,
        sourceLifeId: source.lifeId,
        expiresAfterCycle:
          effect.lifetime?.type === "cycles"
            ? cycle + effect.lifetime.duration
            : null,
      };
    case "modifier:remove":
      return {
        kind: "remove-environment-modifier",
        ...position,
        key: effect.key,
        sourceLifeId: effect.source === "self" ? source.lifeId : undefined,
      };
  }
}

function rotate(offset: Readonly<{ x: number; y: number }>, degrees: number) {
  switch (((degrees % 360) + 360) % 360) {
    case 90:
      return { x: -offset.y, y: offset.x };
    case 180:
      return { x: -offset.x, y: -offset.y };
    case 270:
      return { x: offset.y, y: -offset.x };
    default:
      return offset;
  }
}
