import type { Container } from "pixi.js";
import type { PlayerId } from "@/shared/contracts/Player";
import type { MapComponent } from "../Components/Map.component";
import type { ChunkCoord } from "../Utilities/ChunkIndex";
import { ChunkRenderDebugRenderer } from "../Rendering/ChunkRenderDebug.renderer";
import { ReproductibilityMapRenderer } from "../Rendering/ReproductibilityMap.renderer";
import { SeedRangeMapRenderer } from "../Rendering/SeedRangeMap.renderer";
import { ChunkRenderDebugRenderComponent } from "../Rendering/ChunkRenderDebug.render-component";

/** Orchestre uniquement les overlays de diagnostic de la carte. */
export class MapDebugSystem {
  private readonly chunkModel = new ChunkRenderDebugRenderComponent();
  private readonly chunkView: ChunkRenderDebugRenderer;
  private readonly reproductibilityView: ReproductibilityMapRenderer;
  private readonly seedRangeView: SeedRangeMapRenderer;
  private chunkEnabled = false;
  private chunkDirty = false;
  private reproductibilityEnabled = false;
  private reproductibilityDirty = false;
  private seedRangeEnabled = false;
  private seedRangeDirty = false;
  private seedRangePlayerId: PlayerId | null = null;

  constructor(cellSize: number) {
    this.chunkView = new ChunkRenderDebugRenderer(cellSize);
    this.reproductibilityView = new ReproductibilityMapRenderer(cellSize);
    this.seedRangeView = new SeedRangeMapRenderer(cellSize);
  }

  attachTo(overlay: Container): void {
    overlay.addChild(
      this.reproductibilityView,
      this.seedRangeView,
      this.chunkView,
    );
  }

  update(dtMs: number): void {
    if (this.chunkEnabled && this.chunkModel.update(dtMs))
      this.chunkDirty = true;
  }

  markMapChanged(): void {
    this.reproductibilityDirty = this.reproductibilityEnabled;
    this.seedRangeDirty = this.seedRangeEnabled;
  }

  flash(chunks: ReadonlyArray<ChunkCoord>): void {
    if (!this.chunkEnabled || chunks.length === 0) return;
    this.chunkModel.flash(chunks);
    this.chunkDirty = true;
  }

  needsRender(): boolean {
    return this.chunkDirty || this.reproductibilityDirty || this.seedRangeDirty;
  }

  render(model: MapComponent): void {
    if (this.chunkEnabled && this.chunkDirty) {
      this.chunkView.syncFromModel(
        this.chunkModel,
        model.gridWidth,
        model.gridHeight,
      );
      this.chunkDirty = false;
    }
    if (this.reproductibilityEnabled && this.reproductibilityDirty) {
      this.reproductibilityView.sync(model.createReproductibilityMapSnapshot());
      this.reproductibilityDirty = false;
    }
    if (
      this.seedRangeEnabled &&
      this.seedRangeDirty &&
      this.seedRangePlayerId
    ) {
      this.seedRangeView.sync(
        model.createSeedRangeMapSnapshot(this.seedRangePlayerId),
      );
      this.seedRangeDirty = false;
    }
  }

  setChunkEnabled(enabled: boolean): void {
    this.chunkEnabled = enabled;
    this.chunkView.visible = enabled;
    if (!enabled) {
      this.chunkModel.clear();
      this.chunkView.clear();
      this.chunkDirty = false;
    }
  }

  setReproductibilityEnabled(enabled: boolean): void {
    this.reproductibilityEnabled = enabled;
    this.reproductibilityView.visible = enabled;
    this.reproductibilityDirty = enabled;
    if (!enabled) this.reproductibilityView.clear();
  }

  setSeedRangeEnabled(enabled: boolean): void {
    this.seedRangeEnabled = enabled;
    this.seedRangeView.visible = enabled;
    this.seedRangeDirty = enabled;
    if (!enabled) this.seedRangeView.clear();
  }

  setSeedRangePlayer(playerId: PlayerId): void {
    if (!playerId.trim() || playerId === this.seedRangePlayerId) return;
    this.seedRangePlayerId = playerId;
    this.seedRangeDirty = this.seedRangeEnabled;
  }

  destroy(): void {
    this.chunkView.destroy();
    this.reproductibilityView.destroy();
    this.seedRangeView.destroy();
  }
}
