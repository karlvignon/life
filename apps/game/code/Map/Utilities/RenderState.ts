import {
  DEAD_CELL_COLOR,
  type CellVisualState,
  type MapRenderDelta,
} from "../Types/Render.type";

export function livingCellVisualState(
  x: number,
  y: number,
  fillColor: number,
  lifeRatio = 1,
  growthRatio = 1,
  coreColor: number | null = null,
): CellVisualState {
  return { x, y, alive: true, fillColor, coreColor, lifeRatio, growthRatio };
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
