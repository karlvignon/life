import type { EssenceId } from "@/shared/contracts/Essence";
import {
  createEffectApplier,
  type EffectApplier,
} from "../../../Attributes/main";
import {
  CellCommandGatewayResource,
  LivingCellTag,
  CellGridResource,
  CellRevisionResource,
  CellSpatialResource,
  GridPositionComponentType,
  LifeIdentityComponentType,
  OwnershipComponentType,
  RotationComponentType,
  type CellCommandGateway,
  type CellGridAccess,
  type CellSpatialAccess,
} from "../../../Core/Contracts/Cell.contract";
import { SimulationStepResource } from "../../../Core/Contracts/Simulation.contract";
import type { CommandBuffer } from "../../../Core/ECS/CommandBuffer";
import type { EntityId } from "../../../Core/ECS/EntityId";
import type { World } from "../../../Core/ECS/World";
import { BehaviorSetComponentType } from "../../Components/BehaviorSet.component";
import { EssenceRefComponentType } from "../../Components/EssenceRef.component";
import type { BehaviorDefinition } from "@/shared/contracts/Behavior";
import { createInitialCellState } from "../../Definitions/EssenceDefinition";
import {
  BehaviorCatalogResource,
  type BehaviorCatalog,
} from "../../Resources/BehaviorCatalog.resource";
import {
  EssenceCatalogResource,
  type EssenceCatalog,
} from "../../Resources/EssenceCatalog.resource";
import {
  behaviorsActive,
  createCellGrowthReader,
  type CellGrowth,
} from "../../Utilities/CellGrowth";
import { inheritBehaviorInstances } from "../Evolution/BehaviorInheritance";
import {
  collectHookEffects,
  isLifecycleDefinition,
  type LifecycleCell,
  type LifecycleEffect,
  type LifecycleHookPhase,
} from "./LifecycleEffects";

/**
 * Résolution des effets de cycle de vie d'un pas : une file d'effets vidée en
 * cascade. Une cellule tuée par un effet déclenche aussitôt ses propres effets
 * de mort, et ne peut plus en recevoir.
 *
 * `dead` est l'ensemble des cellules tuées pendant cette résolution : une
 * valeur locale à l'exécution du système, pas un état du monde.
 */
export class LifecycleResolution {
  private readonly cycle: number;
  private readonly essences: EssenceCatalog;
  private readonly behaviors: BehaviorCatalog;
  private readonly grid: CellGridAccess;
  private readonly spatial: CellSpatialAccess;
  private readonly gateway: CellCommandGateway;
  private readonly growthOf: (entity: EntityId) => CellGrowth;
  private readonly effects: EffectApplier;
  private readonly queue: LifecycleEffect[] = [];
  private readonly dead = new Set<EntityId>();
  private cursor = 0;
  private stateChanged = false;

  constructor(
    private readonly world: World,
    private readonly commands: CommandBuffer,
  ) {
    this.cycle = world.resources.get(SimulationStepResource).cycle;
    this.essences = world.resources.get(EssenceCatalogResource);
    this.behaviors = world.resources.get(BehaviorCatalogResource);
    this.grid = world.resources.get(CellGridResource);
    this.spatial = world.resources.get(CellSpatialResource);
    this.gateway = world.resources.get(CellCommandGatewayResource);
    this.growthOf = createCellGrowthReader(world);
    this.effects = createEffectApplier(world, commands);
  }

  /** Les modificateurs innés de la cellule sont actifs : invariants rétablis. */
  refresh(entity: EntityId): void {
    this.effects.refresh(entity);
  }

  /**
   * Tue les cellules qu'un invariant a laissées sans vie. C'est le moteur
   * d'attributs qui en décide : aucune vie n'est comparée à zéro ici.
   */
  killDepleted(): void {
    for (const entity of this.effects.takeDepleted()) this.kill(entity);
  }

  /** Faux tant que la cellule pousse : ses comportements sont sans effet. */
  isActive(entity: EntityId): boolean {
    return behaviorsActive(this.growthOf(entity));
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
    if (!this.isActive(cell.entityId)) return;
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
    // Seule une cellule vivante meurt : rien à faire d'une entité qui n'en
    // est pas une, ou plus une.
    if (!this.world.hasComponent(entity, LivingCellTag)) return;
    const cell = readLifecycleCell(this.world, entity);
    this.dead.add(entity);
    if (cell) this.enqueueHooks("death", cell);
    // Libère immédiatement la case dans l'index spatial.
    if (!this.gateway.despawn(this.world, this.commands, entity)) {
      throw new Error(`Living cell ${entity} could not be despawned`);
    }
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
    if (effect.kind === "spawn-cell") this.resolveSpawn(effect);
    else this.resolveAttributeEffect(effect);
  }

  /**
   * Effet sur des attributs : la cible est résolue ici (case, cellule encore
   * vivante dans cette cascade), le moteur d'attributs fait le reste.
   */
  private resolveAttributeEffect(
    resolved: Extract<LifecycleEffect, { kind: "attribute-effect" }>,
  ): void {
    const { effect, source, x, y } = resolved;
    // Une source déjà morte ne pose plus de modificateur lié à sa vie.
    if (
      effect.type === "modifier:add" &&
      (effect.lifetime?.type ?? "while-source-alive") ===
        "while-source-alive" &&
      this.dead.has(source.entityId)
    ) {
      return;
    }
    const entity = this.livingEntityAt(x, y);
    const outcome = this.effects.apply(
      effect,
      { x, y, entity },
      {
        cause: "lifecycle",
        source: {
          lifeId: source.lifeId,
          essenceId: source.essenceId,
          x: source.x,
          y: source.y,
        },
      },
    );
    if (!outcome.applied) return;
    this.stateChanged = true;
    if (outcome.lethal && entity !== undefined) this.kill(entity);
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
        ? inheritBehaviorInstances(effect.source.behaviors, this.behaviors)
        : [],
    });
  }
}

export function readLifecycleCell(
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
