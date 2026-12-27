import {
  Color,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  type Object3D,
} from "three";
import type { GridBounds } from "@/shared/content/map/grid";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import type { SeedRangeSnapshot } from "@/client/code/Map/Types/Render.type";
import {
  SLAB_COLOR,
  SLAB_FLASH_COLOR,
  SLAB_HOVER_COLOR,
  SLAB_HOVER_MIX,
  SLAB_IN_RANGE_COLOR,
} from "./MapPalette";
import { createSlabGeometry } from "./SlabGeometry";

/**
 * Le sol : une dalle par case, toutes dans un seul maillage instancié.
 * L'instance d'une case a pour rang son index (`y * largeur + x`). Une dalle
 * à portée de semis est claire ; la dalle survolée prend une teinte. Un
 * éclat de diagnostic peut s'y ajouter, le temps qu'il s'éteigne.
 */
export class GroundRenderer {
  readonly object: Object3D;
  private readonly mesh: InstancedMesh;
  private readonly inRange: Uint8Array;
  /** Éclat de chaque dalle, entre 0 et 1. */
  private readonly flash: Float32Array;
  private hovered: number | null = null;
  private readonly color = new Color();
  private readonly hoverColor = new Color(SLAB_HOVER_COLOR);
  private readonly flashColor = new Color(SLAB_FLASH_COLOR);

  constructor(
    display: MapDisplay,
    private readonly grid: GridBounds,
  ) {
    const count = grid.width * grid.height;
    this.inRange = new Uint8Array(count);
    this.flash = new Float32Array(count);
    this.mesh = new InstancedMesh(
      createSlabGeometry(display),
      new MeshStandardMaterial({ roughness: 0.9, metalness: 0 }),
      count,
    );
    this.mesh.receiveShadow = true;
    // Les dalles couvrent toute la carte : la sphère englobante d'un seul
    // exemplaire ne dit rien de ce qui est visible.
    this.mesh.frustumCulled = false;
    const matrix = new Matrix4();
    for (let index = 0; index < count; index += 1) {
      const center = display.cellCenter(
        index % grid.width,
        Math.floor(index / grid.width),
      );
      this.mesh.setMatrixAt(
        index,
        matrix.makeTranslation(center.x, 0, center.y),
      );
      this.paint(index);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.object = this.mesh;
  }

  /** Éclaire les dalles à portée de semis, libres ou occupées. */
  setSeedRange(snapshot: SeedRangeSnapshot): void {
    const next = new Uint8Array(this.inRange.length);
    for (const cells of [snapshot.freeCells, snapshot.occupiedCells]) {
      for (const { x, y } of cells) next[y * this.grid.width + x] = 1;
    }
    for (let index = 0; index < next.length; index += 1) {
      if (next[index] === this.inRange[index]) continue;
      this.inRange[index] = next[index]!;
      this.paint(index);
    }
  }

  /** Teinte la dalle survolée ; `null` quand le pointeur quitte la carte. */
  setHovered(cell: Readonly<{ x: number; y: number }> | null): void {
    const next = cell ? cell.y * this.grid.width + cell.x : null;
    if (next === this.hovered) return;
    const previous = this.hovered;
    this.hovered = next;
    if (previous !== null) this.paint(previous);
    if (next !== null) this.paint(next);
  }

  /** Donne à cette dalle un éclat de diagnostic ; 0 le retire. */
  setFlash(index: number, opacity: number): void {
    if (index < 0 || index >= this.flash.length) return;
    const next = Math.min(1, Math.max(0, opacity));
    if (next === this.flash[index]) return;
    this.flash[index] = next;
    this.paint(index);
  }

  destroy(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardMaterial).dispose();
    this.mesh.dispose();
  }

  private paint(index: number): void {
    this.color.setHex(this.inRange[index] ? SLAB_IN_RANGE_COLOR : SLAB_COLOR);
    if (index === this.hovered) {
      this.color.lerp(this.hoverColor, SLAB_HOVER_MIX);
    }
    if (this.flash[index]! > 0) {
      this.color.lerp(this.flashColor, this.flash[index]!);
    }
    this.mesh.setColorAt(index, this.color);
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
