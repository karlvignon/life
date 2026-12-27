import { Container, Graphics } from "pixi.js";
import {
  pathBounds,
  splitAtHeight,
  type MapDisplay,
} from "@/client/code/Core/Display/MapDisplay";
import {
  cellToChunk,
  chunkKey,
  getChunkCount,
  CHUNK_SIZE,
  type ChunkCoord,
} from "@/client/code/Map/Utilities/ChunkIndex";
import {
  DEAD_CELL_BORDER_COLOR,
  DEAD_CELL_COLOR,
  type CellVisualState,
  type MapRenderSnapshot,
  type MapRenderUpdate,
} from "@/client/code/Map/Types/Render.type";
import { coreInset } from "./CellCore";
import { growthInset } from "./GrowthSize";
import { lifeGaugeHeight, spentLifeColor } from "./LifeGauge";

export class MapRenderer extends Container {
  /** Forme et place des cases à l'écran : carrées ou hexagonales. */
  readonly display: MapDisplay;

  private readonly backgroundLayer: Graphics;
  private readonly livingLayer: Container;
  private readonly overlayLayer: Container;

  private gridWidth = 0;
  private gridHeight = 0;
  private lastRevision = -1;

  private readonly livingCells = new Map<string, CellVisualState>();
  private readonly chunkGraphics = new Map<string, Graphics>();

  constructor(display: MapDisplay) {
    super();

    this.display = display;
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

    const bounds = { width: this.gridWidth, height: this.gridHeight };
    const fill = this.display.mapFill(bounds);
    if (fill.length === 0) return;

    // Un aplat puis le quadrillage : tracés une fois, quand la carte change
    // de dimensions.
    for (const polygon of fill) this.backgroundLayer.poly(polygon);
    this.backgroundLayer.fill(DEAD_CELL_COLOR);
    for (const line of this.display.gridLines(bounds)) {
      this.backgroundLayer.moveTo(line[0]!, line[1]!);
      for (let index = 2; index < line.length; index += 2) {
        this.backgroundLayer.lineTo(line[index]!, line[index + 1]!);
      }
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
    const display = this.display;

    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        const cell = this.livingCells.get(this.cellKey(x, y));
        if (!cell?.alive) {
          continue;
        }

        // Une cellule qui pousse a la forme de sa case, centrée et plus
        // petite : chaque bord est rentré de la même marge.
        const inset = growthInset(display.cellSize, cell.growthRatio);
        const body = display.cellOutline(x, y, inset);
        // Jauge de vie : la couleur vive monte du bas de la cellule sur un
        // fond assombri qui montre la vie perdue.
        const { y: top, height } = pathBounds(body);
        const waterline =
          top + height - lifeGaugeHeight(height, cell.lifeRatio);
        fillGauge(graphic, body, waterline, cell.fillColor);
        // Le centre d'une cellule adverse suit le même niveau de vie.
        const core =
          cell.coreColor === null
            ? null
            : coreInset(display.cellSize - inset * 2);
        if (core !== null) {
          fillGauge(
            graphic,
            display.cellOutline(x, y, inset + core),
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

/** Forme vive sous `waterline`, assombrie au-dessus. */
function fillGauge(
  graphic: Graphics,
  shape: ReadonlyArray<number>,
  waterline: number,
  color: number,
): void {
  const { above, below } = splitAtHeight(shape, waterline);
  if (above.length > 0) graphic.poly(above).fill(spentLifeColor(color));
  if (below.length > 0) graphic.poly(below).fill(color);
}
