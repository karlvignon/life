import {
  BoxGeometry,
  Color,
  ConeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  type BufferGeometry,
  type Object3D,
} from "three";
import type { GridBounds } from "@/shared/content/map/grid";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import type {
  CellVisualState,
  MapRenderUpdate,
} from "@/client/code/Map/Types/Render.type";
import { BehaviorBadges } from "./BehaviorBadges";
import { fixtureShape, lifeBarAltitude, plantSide } from "./CellShape";
import { InstanceSlots } from "./InstanceSlots";
import { LifeBars } from "./LifeBars";
import { LIFE_BAR_NEUTRAL_COLOR, NEUTRAL_FIXTURE_COLOR } from "./MapPalette";

/** Un maillage instancié et ses emplacements, tenus ensemble. */
interface Instances {
  readonly mesh: InstancedMesh;
  readonly slots: InstanceSlots;
}

/**
 * Ce qui vit sur la carte : un cube par plante, de la couleur de sa famille
 * et de la taille de sa pousse, sa barre de vie à la couleur de son équipe,
 * au-dessus d'elle les pastilles des comportements qu'elle porte, et un cône par fixture (petit pour un point de départ, grand pour un arbre
 * sacré, clair tant que personne ne le tient).
 *
 * Quatre maillages instanciés pour toute la carte. Une mise à jour ne réécrit
 * que les cases qu'elle nomme ; rien n'est lu du monde ECS.
 */
export class CellsRenderer {
  readonly object: Object3D;
  private readonly plants: Instances;
  private readonly fixtures: Instances;
  private readonly bars: LifeBars;
  /** Les pastilles des comportements ; la vue leur donne leurs icônes. */
  readonly badges: BehaviorBadges;
  private readonly barSlots = new InstanceSlots();
  private readonly matrix = new Matrix4();
  private readonly color = new Color();
  private lastRevision = -1;
  /**
   * Réglage de diagnostic : chaque plante prend la couleur de son équipe au
   * lieu de celle de sa famille. Vaut pour les cases écrites ensuite.
   */
  teamColors = false;

  constructor(
    private readonly display: MapDisplay,
    private readonly grid: GridBounds,
  ) {
    const capacity = grid.width * grid.height;
    // Un cube et un cône de taille 1, posés sur la hauteur 0 : chaque
    // instance les met à sa taille.
    this.plants = createInstances(
      new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      capacity,
    );
    this.fixtures = createInstances(
      new ConeGeometry(1, 1, 24).translate(0, 0.5, 0),
      capacity,
    );
    this.bars = new LifeBars(capacity, display.cellSize);
    this.badges = new BehaviorBadges(display.cellSize);
    const group = new Group();
    group.add(
      this.plants.mesh,
      this.fixtures.mesh,
      this.bars.object,
      this.badges.object,
    );
    this.object = group;
  }

  /** Les maillages qu'un rayon peut toucher pour viser une case. */
  get pickables(): ReadonlyArray<InstancedMesh> {
    return [this.plants.mesh, this.fixtures.mesh];
  }

  /** L'index de la case de cette instance, touchée par un rayon. */
  cellIndexOf(mesh: Object3D, instanceId: number): number | undefined {
    const instances = [this.plants, this.fixtures].find(
      (candidate) => candidate.mesh === mesh,
    );
    return instances?.slots.keyAt(instanceId);
  }

  /** Applique une mise à jour ; rend les index des cases réécrites. */
  applyUpdate(update: MapRenderUpdate): ReadonlyArray<number> {
    if (update.kind === "full") {
      this.clear();
      this.lastRevision = update.snapshot.revision;
      return update.snapshot.livingCells.map((cell) => this.write(cell));
    }
    if (update.delta.revision <= this.lastRevision) return [];
    this.lastRevision = update.delta.revision;
    return update.delta.changedCells.map((cell) => this.write(cell));
  }

  destroy(): void {
    for (const { mesh } of [this.plants, this.fixtures]) {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
      mesh.dispose();
    }
    this.bars.destroy();
    this.badges.destroy();
  }

  private clear(): void {
    for (const instances of [this.plants, this.fixtures]) {
      instances.slots.clear();
      this.touch(instances);
    }
    this.barSlots.clear();
    this.bars.count = 0;
    this.badges.clear();
  }

  /** Réécrit une case : ce qui y était s'en va, ce qui y vit s'y pose. */
  private write(cell: CellVisualState): number {
    const index = cell.y * this.grid.width + cell.x;
    const target = cell.kind === "plant" ? this.plants : this.fixtures;
    // Une case qui change de nature ou se vide rend son ancien emplacement.
    for (const instances of [this.plants, this.fixtures]) {
      if (!cell.alive || instances !== target) this.release(instances, index);
    }
    if (!cell.alive || cell.kind !== "plant") {
      this.releaseBar(index);
      this.badges.release(index);
    }
    if (!cell.alive) return index;

    const center = this.display.cellCenter(cell.x, cell.y);
    const { cellSize } = this.display;
    if (cell.kind === "plant") {
      const side = plantSide(cellSize, cell.growthRatio);
      this.matrix
        .makeScale(side, side, side)
        .setPosition(center.x, 0, center.y);
      this.color.setHex(
        this.teamColors
          ? (cell.teamColor ?? cell.essenceColor)
          : cell.essenceColor,
      );
      const barAnchor = {
        x: center.x,
        y: lifeBarAltitude(cellSize, cell.growthRatio),
        z: center.y,
      };
      this.bars.write(
        this.barSlots.acquire(index),
        barAnchor,
        cell.lifeRatio,
        cell.teamColor ?? LIFE_BAR_NEUTRAL_COLOR,
      );
      this.bars.count = this.barSlots.count;
      this.badges.write(index, barAnchor, cell.behaviorDisplays);
    } else {
      const { radius, height } = fixtureShape(cell.kind, cellSize);
      this.matrix
        .makeScale(radius, height, radius)
        .setPosition(center.x, 0, center.y);
      this.color.setHex(cell.teamColor ?? NEUTRAL_FIXTURE_COLOR);
    }
    const slot = target.slots.acquire(index);
    target.mesh.setMatrixAt(slot, this.matrix);
    target.mesh.setColorAt(slot, this.color);
    this.touch(target);
    return index;
  }

  private release(instances: Instances, index: number): void {
    const move = instances.slots.release(index);
    if (!move) return;
    if (move.movedFrom !== null) {
      const { mesh } = instances;
      mesh.getMatrixAt(move.movedFrom, this.matrix);
      mesh.setMatrixAt(move.freed, this.matrix);
      mesh.getColorAt(move.movedFrom, this.color);
      mesh.setColorAt(move.freed, this.color);
    }
    this.touch(instances);
  }

  private releaseBar(index: number): void {
    const move = this.barSlots.release(index);
    if (!move) return;
    if (move.movedFrom !== null) this.bars.copy(move.movedFrom, move.freed);
    this.bars.count = this.barSlots.count;
  }

  /** Le maillage a changé : à renvoyer à la carte graphique. */
  private touch({ mesh, slots }: Instances): void {
    mesh.count = slots.count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // La sphère englobante sert à la visée : elle n'est plus à jour.
    mesh.boundingSphere = null;
    mesh.boundingBox = null;
  }
}

function createInstances(
  geometry: BufferGeometry,
  capacity: number,
): Instances {
  const mesh = new InstancedMesh(
    geometry,
    new MeshStandardMaterial({ roughness: 0.65, metalness: 0 }),
    capacity,
  );
  mesh.count = 0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Les instances sont partout sur la carte : rien à écarter d'un bloc.
  mesh.frustumCulled = false;
  // La couleur de chaque instance existe dès le départ, même sans instance.
  mesh.setColorAt(0, new Color(0xffffff));
  return { mesh, slots: new InstanceSlots() };
}
