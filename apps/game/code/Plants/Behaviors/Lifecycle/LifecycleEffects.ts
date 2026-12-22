import type { EffectDefinition } from "@/shared/contracts/Effect";
import type { EssenceId } from "@/shared/contracts/Essence";
import { rotateOffset } from "@/shared/contracts/Grid";
import type { AttributeEffect } from "../../../Attributes/main";
import type { EntityId } from "../../../Core/ECS/EntityId";
import type { BehaviorInstance } from "../../Components/BehaviorSet.component";
import type { BehaviorDefinition } from "@/shared/contracts/Behavior";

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

/**
 * Effet de hook résolu en coordonnées absolues, prêt à être appliqué : une
 * naissance, ou un effet d'attribut que le moteur d'attributs applique.
 */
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
      readonly kind: "attribute-effect";
      readonly x: number;
      readonly y: number;
      readonly effect: AttributeEffect;
      readonly source: LifecycleCell;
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
        effects.push(toAbsoluteEffect(effect, source));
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
      kind: "attribute-effect",
      x: source.x + target.x,
      y: source.y + target.y,
      effect: { type: "heal", amount: definition.amount },
      source,
    });
  }
  return effects;
}

function toAbsoluteEffect(
  declared: EffectDefinition,
  source: LifecycleCell,
): LifecycleEffect {
  const { target, ...effect } = declared;
  const offset = rotateOffset(target, source.rotationDegrees);
  const position = { x: source.x + offset.x, y: source.y + offset.y };
  if (effect.type === "spawn-essence") {
    return {
      kind: "spawn-cell",
      ...position,
      essenceId: effect.essenceId,
      collision: effect.collision ?? "if-empty",
      inheritSourceBehaviors: effect.inheritSourceBehaviors ?? false,
      source,
    };
  }
  return { kind: "attribute-effect", ...position, effect, source };
}
