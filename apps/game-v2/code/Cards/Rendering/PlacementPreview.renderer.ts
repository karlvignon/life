import {
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  TubeGeometry,
  type Object3D,
} from "three";
import type { PlacementPreview } from "@/client/code/Cards/Utilities/CardPlacement";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import { plantSide } from "../../Map/view";
import { ZoneContour } from "./ZoneContour";

/** Opacité des cubes : on voit la case et ce qu'elle porte à travers. */
export const PREVIEW_CUBE_OPACITY = 0.5;
/** Anneau d'une carte behavior, en parts de la taille d'une case. */
export const RING_RADIUS = 0.56;
const RING_TUBE = 0.045;
const RING_SEGMENTS = 96;
/** Emplacements de cubes réservés d'avance ; il en vient d'autres au besoin. */
const INITIAL_CAPACITY = 32;

/**
 * Ce que la carte sélectionnée poserait sur la case visée : un cube
 * translucide par cellule, à la couleur de son essence et à la taille d'une
 * plante adulte. Une carte behavior ne pose rien : un anneau à la couleur de
 * son pouvoir entoure les cases où elle le donne : la case visée, ou toute sa
 * zone quand sa capacité dépasse 1.
 */
export class PlacementPreviewRenderer {
  readonly object: Object3D;
  private readonly group = new Group();
  private readonly geometry: BoxGeometry;
  private readonly material = new MeshStandardMaterial({
    transparent: true,
    opacity: PREVIEW_CUBE_OPACITY,
    depthWrite: false,
    roughness: 0.6,
    metalness: 0,
  });
  private readonly ring: Mesh<TubeGeometry, MeshBasicMaterial>;
  /** Portée que dessine l'anneau : il ne se refait que si elle change. */
  private ringRange = 0;
  private readonly matrix = new Matrix4();
  private readonly color = new Color();
  private readonly side: number;
  private cubes: InstancedMesh;

  constructor(private readonly display: MapDisplay) {
    this.side = plantSide(display.cellSize, 1);
    // Le cube est posé sur la dalle : son origine est au milieu de sa base.
    this.geometry = new BoxGeometry(this.side, this.side, this.side).translate(
      0,
      this.side / 2,
      0,
    );
    this.cubes = this.createCubes(INITIAL_CAPACITY);
    this.ring = new Mesh(
      this.createRing(this.ringRange),
      new MeshBasicMaterial(),
    );
    // À mi-hauteur d'une plante adulte : il la ceint au lieu de s'y cacher.
    this.ring.position.y = this.side / 2;
    this.group.add(this.cubes, this.ring);
    this.group.visible = false;
    this.object = this.group;
  }

  /** Nombre de cubes montrés ; 0 quand rien n'est visé. */
  get cubeCount(): number {
    return this.group.visible ? this.cubes.count : 0;
  }

  /** Couleur de l'anneau d'une carte behavior ; null quand il n'y en a pas. */
  get ringColor(): number | null {
    return this.group.visible && this.ring.visible
      ? this.ring.material.color.getHex()
      : null;
  }

  sync(preview: PlacementPreview | null): void {
    this.group.visible = preview !== null;
    if (!preview) return;

    const { graft } = preview;
    this.ring.visible = graft !== null;
    if (graft) {
      if (preview.graftRange !== this.ringRange) {
        this.ringRange = preview.graftRange;
        this.ring.geometry.dispose();
        this.ring.geometry = this.createRing(this.ringRange);
      }
      const { x, y } = this.display.cellCenter(
        preview.origin.x,
        preview.origin.y,
      );
      this.ring.position.x = x;
      this.ring.position.z = y;
      this.ring.material.color.setHex(graft.power.behavior.display.color);
    }

    const cells = graft ? [] : preview.cells;
    if (cells.length > this.cubes.instanceMatrix.count) {
      this.group.remove(this.cubes);
      this.cubes.dispose();
      this.cubes = this.createCubes(cells.length);
      this.group.add(this.cubes);
    }
    cells.forEach(({ x, y, essence }, index) => {
      const center = this.display.cellCenter(x, y);
      this.cubes.setMatrixAt(
        index,
        this.matrix.makeTranslation(center.x, 0, center.y),
      );
      this.cubes.setColorAt(index, this.color.setHex(essence.color));
    });
    this.cubes.count = cells.length;
    this.cubes.instanceMatrix.needsUpdate = true;
    if (this.cubes.instanceColor) this.cubes.instanceColor.needsUpdate = true;
  }

  destroy(): void {
    this.cubes.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
  }

  /** Anneau posé autour de l'origine : il se déplace avec la case visée. */
  private createRing(range: number): TubeGeometry {
    const { cellSize } = this.display;
    return new TubeGeometry(
      new ZoneContour(this.display, range, RING_RADIUS * cellSize),
      RING_SEGMENTS * (range + 1),
      RING_TUBE * cellSize,
      8,
      true,
    );
  }

  private createCubes(capacity: number): InstancedMesh {
    const cubes = new InstancedMesh(this.geometry, this.material, capacity);
    cubes.count = 0;
    // Les instances couvrent la carte : la boîte du premier cube ne dit pas
    // si le maillage est à l'écran.
    cubes.frustumCulled = false;
    return cubes;
  }
}
