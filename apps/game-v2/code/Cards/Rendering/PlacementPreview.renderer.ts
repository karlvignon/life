import {
  BoxGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  TorusGeometry,
  type Object3D,
} from "three";
import type { PlacementPreview } from "@/client/code/Cards/Utilities/CardPlacement";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import { plantSide } from "../../Map/view";

/** Opacité des cubes : on voit la case et ce qu'elle porte à travers. */
export const PREVIEW_CUBE_OPACITY = 0.5;
const ARROW_COLOR = 0xffffff;
const ARROW_OPACITY = 0.8;
/** Tailles de la flèche, en parts de la taille d'une case. */
const ARROW_LENGTH = 1.25;
const ARROW_HEAD_LENGTH = 0.45;
const ARROW_HEAD_WIDTH = 0.6;
const ARROW_SHAFT_WIDTH = 0.14;
/** Écart entre le haut des cubes et la flèche qui les survole. */
const ARROW_CLEARANCE = 0.25;
/** Anneau d'une carte behavior, en parts de la taille d'une case. */
const RING_RADIUS = 0.56;
const RING_TUBE = 0.045;
/** Emplacements de cubes réservés d'avance ; il en vient d'autres au besoin. */
const INITIAL_CAPACITY = 32;

/**
 * Ce que la carte sélectionnée poserait sur la case visée : un cube
 * translucide par cellule, à la couleur de son essence et à la taille d'une
 * plante adulte, et une flèche qui montre où regardent les cellules. Une
 * carte behavior ne pose rien : un anneau à la couleur de son pouvoir
 * entoure la plante visée.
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
  private readonly arrow: Mesh<ShapeGeometry, MeshBasicMaterial>;
  private readonly ring: Mesh<TorusGeometry, MeshBasicMaterial>;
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
    this.arrow = new Mesh(
      arrowGeometry(display.cellSize),
      new MeshBasicMaterial({
        color: ARROW_COLOR,
        transparent: true,
        opacity: ARROW_OPACITY,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.arrow.position.y = this.side + ARROW_CLEARANCE * display.cellSize;
    this.ring = new Mesh(
      new TorusGeometry(
        RING_RADIUS * display.cellSize,
        RING_TUBE * display.cellSize,
        8,
        48,
      ).rotateX(-Math.PI / 2),
      new MeshBasicMaterial(),
    );
    // À mi-hauteur d'une plante adulte : il la ceint au lieu de s'y cacher.
    this.ring.position.y = this.side / 2;
    this.group.add(this.cubes, this.arrow, this.ring);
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

  /** Direction, au sol, que montre la flèche : (x, z), de longueur 1. */
  get arrowDirection(): { x: number; z: number } {
    const angle = this.arrow.rotation.y;
    return { x: Math.cos(angle), z: -Math.sin(angle) };
  }

  sync(preview: PlacementPreview | null): void {
    this.group.visible = preview !== null;
    if (!preview) return;

    const { graft } = preview;
    this.ring.visible = graft !== null;
    this.arrow.visible = graft === null;
    if (graft) {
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

    this.placeArrow(preview);
  }

  destroy(): void {
    this.cubes.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.arrow.geometry.dispose();
    this.arrow.material.dispose();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
  }

  /**
   * Au milieu de l'emprise du motif (à mi-chemin, dans le repère de la
   * grille, entre la case visée et le coin opposé), tournée vers la case
   * « devant » les cellules posées.
   */
  private placeArrow({ origin, bounds, rotation }: PlacementPreview): void {
    const start = this.display.cellCenter(origin.x, origin.y);
    const toMiddle = this.display.offsetVector({
      x: (bounds.width - 1) / 2,
      y: (bounds.height - 1) / 2,
    });
    this.arrow.position.x = start.x + toMiddle.x;
    this.arrow.position.z = start.y + toMiddle.y;
    // La flèche est dessinée vers +X ; un tour autour de la verticale amène
    // +X sur (cos, 0, -sin).
    const forward = this.display.forwardVector(rotation);
    this.arrow.rotation.y = -Math.atan2(forward.y, forward.x);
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

/** Une flèche à plat sur le sol, pointée vers +X, centrée sur l'origine. */
function arrowGeometry(cellSize: number): ShapeGeometry {
  const tip = (ARROW_LENGTH / 2) * cellSize;
  const neck = tip - ARROW_HEAD_LENGTH * cellSize;
  const shaft = (ARROW_SHAFT_WIDTH / 2) * cellSize;
  const head = (ARROW_HEAD_WIDTH / 2) * cellSize;
  const shape = new Shape()
    .moveTo(-tip, -shaft)
    .lineTo(neck, -shaft)
    .lineTo(neck, -head)
    .lineTo(tip, 0)
    .lineTo(neck, head)
    .lineTo(neck, shaft)
    .lineTo(-tip, shaft)
    .closePath();
  // Le tracé est dans le plan vertical : on le couche sur le sol.
  return new ShapeGeometry(shape).rotateX(-Math.PI / 2);
}
