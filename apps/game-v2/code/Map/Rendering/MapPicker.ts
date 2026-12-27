import { Plane, Raycaster, Vector2, Vector3, type Camera } from "three";
import type { CellOffset, GridBounds } from "@/shared/content/map/grid";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import type { MapPicking } from "@/client/code/Map/Resources/MapPicking.resource";
import { unpackIndex } from "@/client/code/Map/Types/Grid.type";
import type { CellsRenderer } from "./Cells.renderer";

/** Le dessus des dalles : le plan sur lequel la carte est posée. */
const GROUND = new Plane(new Vector3(0, 1, 0), 0);

/**
 * La visée d'une carte en volume : un rayon part de la caméra par le point
 * de l'écran. S'il touche une plante ou une fixture, c'est sa case qui est
 * visée, même si le rayon finit sur la dalle d'une case voisine ; sinon
 * c'est la case de la dalle qu'il atteint.
 */
export class MapPicker implements MapPicking {
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();
  private readonly hit = new Vector3();

  constructor(
    private readonly camera: Camera,
    private readonly display: MapDisplay,
    private readonly grid: GridBounds,
    private readonly cells: CellsRenderer,
    /** Taille de la surface de jeu, en pixels : celle des points visés. */
    private readonly screenSize: () => { width: number; height: number },
  ) {}

  cellAt(screenX: number, screenY: number): Readonly<CellOffset> | null {
    const { width, height } = this.screenSize();
    if (width <= 0 || height <= 0) return null;
    this.pointer.set((screenX / width) * 2 - 1, 1 - (screenY / height) * 2);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const [touched] = this.raycaster.intersectObjects(
      [...this.cells.pickables],
      false,
    );
    if (touched?.instanceId !== undefined) {
      const index = this.cells.cellIndexOf(touched.object, touched.instanceId);
      if (index !== undefined) return unpackIndex(index, this.grid.width);
    }

    if (!this.raycaster.ray.intersectPlane(GROUND, this.hit)) return null;
    const { x, y } = this.display.cellAt(this.hit.x, this.hit.z);
    const inside =
      x >= 0 && y >= 0 && x < this.grid.width && y < this.grid.height;
    return inside ? { x, y } : null;
  }
}
