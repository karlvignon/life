import type { PlayerId } from "@/shared/contracts/Player";
import type { TeamResolver } from "@/shared/contracts/Team";
import type { CellChangeSet } from "../Components/CellChangeSet.component";
import type { MapComponent } from "../Components/Map.component";
import {
  mergeRenderDeltas,
  type MapRenderDelta,
  type MapRenderUpdate,
} from "../Types/Render.type";
import type { MapRenderer } from "../Rendering/Map.renderer";
import type { ChunkCoord } from "../Utilities/ChunkIndex";

/** Prépare et applique les snapshots/deltas visuels sans porter de règle métier. */
export class MapRenderSystem {
  private pendingUpdate: MapRenderUpdate | null = null;
  private pendingDelta: MapRenderDelta | null = null;
  private dirty = false;
  private teamColorsEnabled = false;

  constructor(
    private readonly view: MapRenderer,
    private readonly teamResolver?: TeamResolver,
  ) {}

  needsRender(): boolean {
    return this.dirty;
  }

  setTeamColorsEnabled(
    enabled: boolean,
    model: MapComponent,
    cellSize: number,
  ): void {
    if (this.teamColorsEnabled === enabled) return;
    this.teamColorsEnabled = enabled;
    this.queueFullSnapshot(model, cellSize);
  }

  queueFullSnapshot(model: MapComponent, cellSize: number): void {
    this.pendingUpdate = {
      kind: "full",
      snapshot: model.createRenderSnapshot(cellSize, this.resolvePlayerColor),
    };
    this.pendingDelta = null;
    this.dirty = true;
  }

  queueDelta(model: MapComponent, changeSet: CellChangeSet): void {
    if (changeSet.changes.length === 0) return;
    const nextDelta: MapRenderDelta = {
      revision: model.getRenderRevision(),
      changedCells: model.cellChangesToVisualStates(
        changeSet,
        this.resolvePlayerColor,
      ),
    };
    this.pendingDelta = mergeRenderDeltas(this.pendingDelta, nextDelta);
    this.pendingUpdate = { kind: "delta", delta: this.pendingDelta };
    this.dirty = true;
  }

  render(): ReadonlyArray<ChunkCoord> {
    if (!this.dirty || !this.pendingUpdate) return [];
    const renderedChunks = this.view.applyUpdate(this.pendingUpdate);
    this.dirty = false;
    this.pendingUpdate = null;
    this.pendingDelta = null;
    return renderedChunks;
  }

  private readonly resolvePlayerColor = (playerId: PlayerId): number | null => {
    if (!this.teamColorsEnabled) return null;
    return this.teamResolver?.getPlayerTeam(playerId)?.color ?? null;
  };
}
