import {
  Color,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  SphereGeometry,
  type Object3D,
} from "three";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import type { SporesSnapshot } from "@/client/code/Map/Types/Spore.type";
import { SPORE_RADIUS, SPORE_SPREAD } from "./CellShape";

/** Sphères par spore, réparties autour du centre de sa case. */
const SPHERES_PER_SPORE = 3;

/**
 * Les spores de la carte : trois petites sphères sur la case, à la couleur
 * de l'équipe qui les a déposés. Une case qui porte un spore est libre.
 */
export class SporesRenderer {
  readonly object: Object3D;
  private readonly mesh: InstancedMesh;
  private readonly matrix = new Matrix4();
  private readonly color = new Color();

  /** `capacity` : le nombre de cases de la carte, une par spore au plus. */
  constructor(
    private readonly display: MapDisplay,
    capacity: number,
  ) {
    this.mesh = new InstancedMesh(
      new SphereGeometry(display.cellSize * SPORE_RADIUS, 12, 8),
      new MeshStandardMaterial({ roughness: 0.5, metalness: 0 }),
      capacity * SPHERES_PER_SPORE,
    );
    this.mesh.count = 0;
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.object = this.mesh;
  }

  sync(snapshot: SporesSnapshot): void {
    const { cellSize } = this.display;
    const altitude = cellSize * SPORE_RADIUS;
    let instance = 0;
    for (const { x, y, color } of snapshot.spores) {
      const center = this.display.cellCenter(x, y);
      this.color.setHex(color);
      for (let sphere = 0; sphere < SPHERES_PER_SPORE; sphere += 1) {
        const angle = (sphere / SPHERES_PER_SPORE) * Math.PI * 2 + Math.PI / 2;
        this.mesh.setMatrixAt(
          instance,
          this.matrix.makeTranslation(
            center.x + Math.cos(angle) * cellSize * SPORE_SPREAD,
            altitude,
            center.y + Math.sin(angle) * cellSize * SPORE_SPREAD,
          ),
        );
        this.mesh.setColorAt(instance, this.color);
        instance += 1;
      }
    }
    this.mesh.count = instance;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  destroy(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardMaterial).dispose();
    this.mesh.dispose();
  }
}
