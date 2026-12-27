import type { EffectDefinition } from "@/shared/content/effects";
import type { EssenceId } from "@/shared/content/essences";
import type { CellOffset, MapGrid } from "@/shared/content/map/grid";
import type {
  BehaviorDefinition,
  BehaviorInstance,
} from "@/shared/content/behaviors";
import type { AttributeEffect } from "../attributes/effects";

export type LifecycleHookPhase = "birth" | "cycle" | "death";

/** Ce qu'un hook lit de la cellule qui le déclenche. */
export interface LifecycleCell {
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

export type EssenceAt = (x: number, y: number) => EssenceId | undefined;

export function isLifecycleDefinition(
  definition: Readonly<BehaviorDefinition>,
): boolean {
  return (
    definition.kind === "lifecycle.effects" ||
    definition.kind === "lifecycle.formation-heal"
  );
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
  essenceAt: EssenceAt,
): LifecycleEffect<TCell>[] {
  const effects: LifecycleEffect<TCell>[] = [];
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
        effects.push(toAbsoluteEffect(grid, effect, source));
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
      const neighbor = targetOf(grid, source, offset);
      const essenceId = essenceAt(neighbor.x, neighbor.y);
      return (
        essenceId !== undefined &&
        (!definition.requiredEssenceId ||
          essenceId === definition.requiredEssenceId)
      );
    });
    if (!formationComplete) continue;
    const target = targetOf(grid, source, definition.target);
    effects.push({
      kind: "attribute-effect",
      x: target.x,
      y: target.y,
      effect: { type: "heal", amount: definition.amount },
      source,
    });
  }
  return effects;
}

/** Case que vise un décalage déclaré, depuis la cellule et dans son sens. */
function targetOf(
  grid: MapGrid,
  source: LifecycleCell,
  offset: Readonly<CellOffset>,
): CellOffset {
  return grid.translate(
    source,
    grid.rotateOffset(offset, source.rotationDegrees),
  );
}

function toAbsoluteEffect<TCell extends LifecycleCell>(
  grid: MapGrid,
  declared: EffectDefinition,
  source: TCell,
): LifecycleEffect<TCell> {
  const { target, ...effect } = declared;
  const position = targetOf(grid, source, target);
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
