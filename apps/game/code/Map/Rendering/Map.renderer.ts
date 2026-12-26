import { Container, Graphics } from "pixi.js";
import {
  cellToChunk,
  chunkKey,
  getChunkCount,
  CHUNK_SIZE,
  type ChunkCoord,
} from "../Utilities/ChunkIndex";
import {
  DEAD_CELL_BORDER_COLOR,
  DEAD_CELL_COLOR,
  type CellVisualState,
  type MapRenderSnapshot,
  type MapRenderUpdate,
} from "../Types/Render.type";
import { coreInset } from "./CellCore";
import { growthInset } from "./GrowthSize";
import { lifeGaugeHeight, spentLifeColor } from "./LifeGauge";

export class MapRenderer extends Container {
  readonly cellSize: number;

  private readonly backgroundLayer: Graphics;
  private readonly livingLayer: Container;
  private readonly overlayLayer: Container;

  private gridWidth = 0;
  private gridHeight = 0;
  private lastRevision = -1;

  private readonly livingCells = new Map<string, CellVisualState>();
  private readonly chunkGraphics = new Map<string, Graphics>();

  constructor(cellSize: number) {
    super();

    this.cellSize = cellSize;
    this.backgroundLayer = new Graphics();
    this.livingLayer = new Container();
    this.overlayLayer = new Container();

    this.addChild(this.backgroundLayer, this.livingLayer, this.overlayLayer);
  }

  getOverlayLayer(): Container {
    return this.overlayLayer;
  }

  applyUpdate(update: MapRenderUpdate): ReadonlyArray<ChunkCoord> {
    if (update.kind === "full") {
      return this.rebuildStructure(update.snapshot);
    }

    if (update.delta.revision <= this.lastRevision) {
      return [];
    }

    const renderedChunks = this.applyDelta(update.delta.changedCells);
    this.lastRevision = update.delta.revision;
    return renderedChunks;
  }

  rebuildStructure(snapshot: MapRenderSnapshot): ReadonlyArray<ChunkCoord> {
    this.gridWidth = snapshot.gridWidth;
    this.gridHeight = snapshot.gridHeight;
    this.lastRevision = snapshot.revision;

    this.livingCells.clear();
    this.clearLivingLayer();
    this.drawBackground();

    for (const cell of snapshot.livingCells) {
      this.livingCells.set(this.cellKey(cell.x, cell.y), cell);
    }

    return this.redrawAllChunks();
  }

  private applyDelta(
    changedCells: ReadonlyArray<CellVisualState>,
  ): ReadonlyArray<ChunkCoord> {
    const dirtyChunks = new Set<string>();

    for (const cell of changedCells) {
      const key = this.cellKey(cell.x, cell.y);
      const { cx, cy } = cellToChunk(cell.x, cell.y);
      dirtyChunks.add(chunkKey(cx, cy));

      if (cell.alive) {
        this.livingCells.set(key, cell);
      } else {
        this.livingCells.delete(key);
      }
    }

    return [...dirtyChunks].map((key) => this.redrawChunk(key));
  }

  private drawBackground(): void {
    this.backgroundLayer.clear();

    const cellSize = this.cellSize;
    const width = this.gridWidth * cellSize;
    const height = this.gridHeight * cellSize;
    if (width === 0 || height === 0) return;

    // Un aplat et un quadrillage : le coût suit le nombre de lignes et de
    // colonnes, pas le nombre de cases.
    this.backgroundLayer.rect(0, 0, width, height).fill(DEAD_CELL_COLOR);
    for (let x = 0; x <= this.gridWidth; x++) {
      this.backgroundLayer.moveTo(x * cellSize, 0).lineTo(x * cellSize, height);
    }
    for (let y = 0; y <= this.gridHeight; y++) {
      this.backgroundLayer.moveTo(0, y * cellSize).lineTo(width, y * cellSize);
    }
    this.backgroundLayer.stroke({ width: 1, color: DEAD_CELL_BORDER_COLOR });
  }

  private redrawAllChunks(): ReadonlyArray<ChunkCoord> {
    const { chunkCols, chunkRows } = getChunkCount(
      this.gridWidth,
      this.gridHeight,
    );

    const renderedChunks: ChunkCoord[] = [];

    for (let cy = 0; cy < chunkRows; cy++) {
      for (let cx = 0; cx < chunkCols; cx++) {
        renderedChunks.push(this.redrawChunk(chunkKey(cx, cy)));
      }
    }

    return renderedChunks;
  }

  private redrawChunk(key: string): ChunkCoord {
    const [cxRaw, cyRaw] = key.split(",").map(Number);
    const cx = cxRaw;
    const cy = cyRaw;

    let graphic = this.chunkGraphics.get(key);
    if (!graphic) {
      graphic = new Graphics();
      this.chunkGraphics.set(key, graphic);
      this.livingLayer.addChild(graphic);
    }

    graphic.clear();

    const startX = cx * CHUNK_SIZE;
    const startY = cy * CHUNK_SIZE;
    const endX = Math.min(startX + CHUNK_SIZE, this.gridWidth);
    const endY = Math.min(startY + CHUNK_SIZE, this.gridHeight);
    const cellSize = this.cellSize;

    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        const cell = this.livingCells.get(this.cellKey(x, y));
        if (!cell?.alive) {
          continue;
        }

        // Une cellule qui pousse occupe un carré centré, plus petit que sa
        // case.
        const inset = growthInset(cellSize, cell.growthRatio);
        const size = cellSize - inset * 2;
        const left = x * cellSize + inset;
        const top = y * cellSize + inset;
        // Jauge de vie : la couleur vive monte du bas du carré sur un fond
        // assombri qui montre la vie perdue.
        const waterline = top + size - lifeGaugeHeight(size, cell.lifeRatio);
        fillGauge(graphic, left, top, size, waterline, cell.fillColor);
        // Le centre d'une cellule adverse suit le même niveau de vie.
        const core = cell.coreColor === null ? null : coreInset(size);
        if (core !== null) {
          fillGauge(
            graphic,
            left + core,
            top + core,
            size - core * 2,
            waterline,
            cell.coreColor!,
          );
        }
      }
    }

    return { cx, cy };
  }

  private clearLivingLayer(): void {
    for (const graphic of this.chunkGraphics.values()) {
      this.livingLayer.removeChild(graphic);
      graphic.destroy();
    }

    this.chunkGraphics.clear();
  }

  private cellKey(x: number, y: number): string {
    return `${x},${y}`;
  }

  destroyGrid(): void {
    this.clearLivingLayer();
    this.backgroundLayer.clear();
    this.livingCells.clear();
    this.overlayLayer.removeChildren();
  }
}

/** Carré vif sous `waterline`, assombri au-dessus. */
function fillGauge(
  graphic: Graphics,
  left: number,
  top: number,
  size: number,
  waterline: number,
  color: number,
): void {
  const spent = Math.min(size, Math.max(0, waterline - top));
  if (spent > 0) {
    graphic.rect(left, top, size, spent).fill(spentLifeColor(color));
  }
  if (spent < size) {
    graphic.rect(left, top + spent, size, size - spent).fill(color);
  }
}
