import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  TorusGeometry,
  type Object3D,
} from "three";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import type { WaypointVisualState } from "@/client/code/Map/Types/Waypoint.type";

/** Tailles du repère, en parts de la taille d'une case. */
const POLE_HEIGHT = 1.3;
const POLE_RADIUS = 0.025;
const GEM_RADIUS = 0.16;
const RING_RADIUS = 0.36;
const RING_TUBE = 0.035;
/** Part de sa couleur que le repère émet : il se lit même dans l'ombre. */
const GLOW = 0.6;

/**
 * Le waypoint du joueur : un anneau posé sur la case visée, et un mât coiffé
 * d'une gemme pour le voir de loin, à la couleur du joueur.
 */
export class WaypointRenderer {
  readonly object: Object3D;
  private readonly group = new Group();
  private readonly material = new MeshStandardMaterial({
    roughness: 0.4,
    metalness: 0,
  });

  constructor(private readonly display: MapDisplay) {
    const { cellSize } = display;
    const ring = new Mesh(
      new TorusGeometry(cellSize * RING_RADIUS, cellSize * RING_TUBE, 8, 32),
      this.material,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = cellSize * RING_TUBE;
    const pole = new Mesh(
      new CylinderGeometry(
        cellSize * POLE_RADIUS,
        cellSize * POLE_RADIUS,
        cellSize * POLE_HEIGHT,
        8,
      ),
      this.material,
    );
    pole.position.y = (cellSize * POLE_HEIGHT) / 2;
    const gem = new Mesh(
      new OctahedronGeometry(cellSize * GEM_RADIUS),
      this.material,
    );
    gem.position.y = cellSize * (POLE_HEIGHT + GEM_RADIUS);
    gem.castShadow = true;
    this.group.add(ring, pole, gem);
    this.group.visible = false;
    this.object = this.group;
  }

  sync(marker: Readonly<WaypointVisualState> | null): void {
    this.group.visible = marker !== null;
    if (!marker) return;
    const center = this.display.cellCenter(marker.x, marker.y);
    this.group.position.set(center.x, 0, center.y);
    this.material.color.setHex(marker.color);
    this.material.emissive.setHex(marker.color).multiplyScalar(GLOW);
  }

  destroy(): void {
    for (const child of this.group.children) {
      (child as Mesh).geometry.dispose();
    }
    this.material.dispose();
  }
}
