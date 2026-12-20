import type { EssenceId } from "@/shared/contracts/Essence";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { BehaviorInstance } from "../Components/BehaviorSet.component";
import type {
  BehaviorDefinition,
  LifecycleEffectDefinition,
} from "../Definitions/BehaviorDefinition";

export type LifecycleHookPhase = "birth" | "cycle" | "death";

/** Vue immuable de la cellule qui déclenche un hook. */
export interface LifecycleCell {
  readonly entityId: EntityId;
  readonly x: number;
  readonly y: number;
  readonly essenceId: EssenceId;
  readonly playerId: string;
  readonly teamId: string;
  readonly rotationDegrees: number;
  readonly lifeId: string;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
}

/** Effet de hook résolu en coordonnées absolues, prêt à être appliqué. */
export type LifecycleEffect =
  | {
      readonly kind: "spawn-cell";
      readonly x: number;
      readonly y: number;
      readonly essenceId: EssenceId;
      readonly collision: "if-empty" | "replace";
      readonly inheritSourceBehaviors: boolean;
      readonly source: LifecycleCell;
    }
  | {
      readonly kind: "damage-cell";
      readonly x: number;
      readonly y: number;
      readonly amount: number;
    }
  | {
      readonly kind: "heal-cell";
      readonly x: number;
      readonly y: number;
      readonly amount: number;
    }
  | {
      readonly kind: "add-cell-state";
      readonly x: number;
      readonly y: number;
      readonly property: "life" | "maximumLife" | "reproductionPoints";
      readonly value: number;
    }
  | {
      readonly kind: "add-environment-modifier";
      readonly x: number;
      readonly y: number;
      readonly key: string;
      readonly property: "degrees" | "windStrength";
      readonly mode: "absolute" | "proportional";
      readonly value: number;
      readonly source: LifecycleCell;
      readonly expiresAfterCycle: number | null;
      /** Le modificateur disparaît avec sa cellule source. */
      readonly whileSourceAlive: boolean;
    }
  | {
      readonly kind: "remove-environment-modifier";
      readonly x: number;
      readonly y: number;
      readonly key: string;
      readonly sourceLifeId?: string;
    };

export type EssenceAt = (x: number, y: number) => EssenceId | undefined;

export function isLifecycleDefinition(
  definition: Readonly<BehaviorDefinition>,
): boolean {
  return (
    definition.kind === "lifecycle.effects" ||
    definition.kind === "lifecycle.formation-heal"
  );
}

/** Fonction pure : traduit les hooks d'une cellule en effets absolus. */
export function collectHookEffects(
  phase: LifecycleHookPhase,
  definitions: ReadonlyArray<Readonly<BehaviorDefinition>>,
  source: LifecycleCell,
  cycle: number,
  essenceAt: EssenceAt,
): LifecycleEffect[] {
  const effects: LifecycleEffect[] = [];
  for (const definition of definitions) {
    if (definition.kind === "lifecycle.effects") {
      const declared =
        phase === "birth"
          ? (definition.onBirth ?? [])
          : phase === "death"
            ? (definition.onDeath ?? [])
            : definition.onCycle && cycle % definition.onCycle.every === 0
              ? definition.onCycle.effects
              : [];
      for (const effect of declared) {
        effects.push(toAbsoluteEffect(effect, source, cycle));
      }
      continue;
    }
    if (
      phase !== "cycle" ||
      definition.kind !== "lifecycle.formation-heal" ||
      cycle % definition.every !== 0
    ) {
      continue;
    }
    const formationComplete = definition.requiredNeighbors.every((offset) => {
      const rotated = rotateOffset(offset, source.rotationDegrees);
      const essenceId = essenceAt(source.x + rotated.x, source.y + rotated.y);
      return (
        essenceId !== undefined &&
        (!definition.requiredEssenceId ||
          essenceId === definition.requiredEssenceId)
      );
    });
    if (!formationComplete) continue;
    const target = rotateOffset(definition.target, source.rotationDegrees);
    effects.push({
      kind: "heal-cell",
      x: source.x + target.x,
      y: source.y + target.y,
      amount: definition.amount,
    });
  }
  return effects;
}

function toAbsoluteEffect(
  effect: LifecycleEffectDefinition,
  source: LifecycleCell,
  cycle: number,
): LifecycleEffect {
  const target = rotateOffset(effect.target, source.rotationDegrees);
  const position = { x: source.x + target.x, y: source.y + target.y };
  switch (effect.type) {
    case "spawn-essence":
      return {
        kind: "spawn-cell",
        ...position,
        essenceId: effect.essenceId,
        collision: effect.collision ?? "if-empty",
        inheritSourceBehaviors: effect.inheritSourceBehaviors ?? false,
        source,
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
    case "modifier:add": {
      const lifetime = effect.lifetime ?? { type: "while-source-alive" };
      return {
        kind: "add-environment-modifier",
        ...position,
        key: effect.key,
        property: effect.property,
        mode: effect.mode,
        value: effect.value,
        source,
        expiresAfterCycle:
          lifetime.type === "cycles" ? cycle + lifetime.duration : null,
        whileSourceAlive: lifetime.type === "while-source-alive",
      };
    }
    case "modifier:remove":
      return {
        kind: "remove-environment-modifier",
        ...position,
        key: effect.key,
        sourceLifeId:
          (effect.source ?? "self") === "self" ? source.lifeId : undefined,
      };
  }
}

function rotateOffset(
  offset: Readonly<{ x: number; y: number }>,
  degrees: number,
): Readonly<{ x: number; y: number }> {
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
