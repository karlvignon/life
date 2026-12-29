import type { BehaviorDisplay } from "@/shared/content/behaviorDisplay";
import { NO_BEHAVIOR_DISPLAYS } from "../../Plants/main";
import {
  DEAD_CELL_COLOR,
  type CellVisualKind,
  type CellVisualState,
  type MapRenderDelta,
} from "../Types/Render.type";

/** Ce qui identifie une cellule, au-delà de sa teinte à plat. */
export interface CellVisualIdentity {
  readonly kind: CellVisualKind;
  readonly essenceColor: number;
  readonly teamColor: number | null;
  /** Famille de son essence ; absente, la cellule n'en dit aucune. */
  readonly familyId?: string | null;
}

/**
 * `identity` : sans elle, la cellule est une plante sans équipe, de la
 * couleur dont elle est remplie.
 */
export function livingCellVisualState(
  x: number,
  y: number,
  fillColor: number,
  lifeRatio = 1,
  growthRatio = 1,
  coreColor: number | null = null,
  identity: CellVisualIdentity = {
    kind: "plant",
    essenceColor: fillColor,
    teamColor: null,
  },
  behaviorDisplays: ReadonlyArray<BehaviorDisplay> = NO_BEHAVIOR_DISPLAYS,
  nextGrowthRatio = growthRatio,
): CellVisualState {
  return {
    x,
    y,
    alive: true,
    fillColor,
    coreColor,
    lifeRatio,
    growthRatio,
    nextGrowthRatio,
    kind: identity.kind,
    essenceColor: identity.essenceColor,
    familyId: identity.familyId ?? null,
    teamColor: identity.teamColor,
    behaviorDisplays,
  };
}

export function deadCellVisualState(x: number, y: number): CellVisualState {
  return {
    x,
    y,
    alive: false,
    fillColor: DEAD_CELL_COLOR,
    coreColor: null,
    lifeRatio: 0,
    growthRatio: 1,
    nextGrowthRatio: 1,
    kind: "plant",
    essenceColor: DEAD_CELL_COLOR,
    familyId: null,
    teamColor: null,
    behaviorDisplays: NO_BEHAVIOR_DISPLAYS,
  };
}

/** Part de vie restante d'une cellule, bornée à [0, 1]. */
export function lifeRatioOf(life: number, maximumLife: number): number {
  if (!(maximumLife > 0) || !(life > 0)) return 0;
  return Math.min(1, life / maximumLife);
}

export function mergeRenderDeltas(
  previous: MapRenderDelta | null,
  next: MapRenderDelta,
): MapRenderDelta {
  if (!previous || previous.changedCells.length === 0) {
    return next;
  }

  const merged = new Map<string, CellVisualState>();

  for (const cell of previous.changedCells) {
    merged.set(`${cell.x},${cell.y}`, cell);
  }

  for (const cell of next.changedCells) {
    merged.set(`${cell.x},${cell.y}`, cell);
  }

  return {
    revision: next.revision,
    changedCells: [...merged.values()],
  };
}
