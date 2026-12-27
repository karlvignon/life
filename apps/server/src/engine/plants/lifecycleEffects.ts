import type { EffectDefinition } from "@/shared/content/effects";
import type { EssenceId } from "@/shared/content/essences";
import type { MapGrid } from "@/shared/content/map/grid";
import type {
  BehaviorDefinition,
  BehaviorInstance,
} from "@/shared/content/behaviors";
import type { AttributeEffect } from "../attributes/effects";

export type LifecycleHookPhase = "appear" | "birth" | "cycle" | "death";

/** Ce qu'un hook lit de la cellule qui le déclenche. */
export interface LifecycleCell {
  readonly x: number;
  readonly y: number;
  readonly essenceId: EssenceId;
  readonly playerId: string;
  readonly teamId: string;
  readonly lifeId: string;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
}

/**
 * Effet de hook résolu en coordonnées absolues, prêt à être appliqué : une
 * naissance, un dépôt de spore, ou un effet d'attribut que le moteur
 * d'attributs applique.
 */
export type LifecycleEffect<TCell extends LifecycleCell = LifecycleCell> =
  | {
      readonly kind: "spawn-cell";
      readonly x: number;
      readonly y: number;
      readonly essenceId: EssenceId;
      readonly collision: "if-empty" | "replace";
      readonly inheritSourceBehaviors: boolean;
      readonly source: TCell;
    }
  | {
      readonly kind: "drop-spore";
      readonly x: number;
      readonly y: number;
      readonly source: TCell;
    }
  | {
      readonly kind: "attribute-effect";
      readonly x: number;
      readonly y: number;
      readonly effect: AttributeEffect;
      readonly source: TCell;
    };

export function isLifecycleDefinition(
  definition: Readonly<BehaviorDefinition>,
): boolean {
  return definition.kind === "lifecycle.effects";
}

/**
 * Fonction pure : traduit les hooks d'une cellule en effets absolus, sur la
 * grille où elle vit.
 */
export function collectHookEffects<TCell extends LifecycleCell>(
  grid: MapGrid,
  phase: LifecycleHookPhase,
  definitions: ReadonlyArray<Readonly<BehaviorDefinition>>,
  source: TCell,
  cycle: number,
): LifecycleEffect<TCell>[] {
  const effects: LifecycleEffect<TCell>[] = [];
  for (const definition of definitions) {
    if (definition.kind !== "lifecycle.effects") continue;
    const declared =
      phase === "appear"
        ? (definition.onAppear ?? [])
        : phase === "birth"
          ? (definition.onBirth ?? [])
          : phase === "death"
            ? (definition.onDeath ?? [])
            : definition.onCycle && cycle % definition.onCycle.every === 0
              ? definition.onCycle.effects
              : [];
    for (const effect of declared) {
      effects.push(toAbsoluteEffect(grid, effect, source));
    }
  }
  return effects;
}

function toAbsoluteEffect<TCell extends LifecycleCell>(
  grid: MapGrid,
  declared: EffectDefinition,
  source: TCell,
): LifecycleEffect<TCell> {
  const { target, ...effect } = declared;
  const position = grid.translate(source, target);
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
  if (effect.type === "drop-spore") {
    return { kind: "drop-spore", ...position, source };
  }
  return { kind: "attribute-effect", ...position, effect, source };
}
