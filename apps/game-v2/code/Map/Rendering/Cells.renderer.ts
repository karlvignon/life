import {
  BoxGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Vector3,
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
import {
  fixtureShape,
  flowerHeight,
  lifeBarAltitude,
  mushroomHeight,
  plantSide,
  treeHeight,
} from "./CellShape";
import {
  createFlowerVariants,
  flowerPetalAge,
  flowerStageOf,
  flowerVariantOf,
} from "./FlowerGenerator";
import { GrowthAnimation } from "./GrowthAnimation";
import { InstanceSlots } from "./InstanceSlots";
import { LifeBars } from "./LifeBars";
import {
  FLOWER_BUD_COLOR,
  FLOWER_YOUNG_PETAL_PALENESS,
  LIFE_BAR_NEUTRAL_COLOR,
  MUSHROOM_YOUNG_CAP_PALENESS,
  NEUTRAL_FIXTURE_COLOR,
  TREE_SPROUT_COLOR,
  TREE_TRUNK_COLOR,
} from "./MapPalette";
import {
  createMushroomVariants,
  mushroomCapAge,
  mushroomStageOf,
  mushroomVariantOf,
} from "./MushroomGenerator";
import { plantTwistOf } from "./PlantGeometry";
import {
  createTreeVariants,
  treeBarkAge,
  treeStageOf,
  treeVariantOf,
} from "./TreeGenerator";

/** Les familles dont les plantes ont une forme à elles. */
const TREE_FAMILY_ID = "tree";
const MUSHROOM_FAMILY_ID = "mushroom";
const FLOWER_FAMILY_ID = "flora";
/**
 * Les troncs font de l'ombre. À couper si une grande carte pleine d'arbres
 * coûte trop : le feuillage en fait encore.
 */
const TRUNKS_CAST_SHADOWS = true;

const SPROUT_COLOR = new Color(TREE_SPROUT_COLOR);
const TRUNK_COLOR = new Color(TREE_TRUNK_COLOR);
const WHITE = new Color(0xffffff);
const BUD_COLOR = new Color(FLOWER_BUD_COLOR);

/**
 * Des objets d'une même forme : leurs maillages instanciés, qui ont tous la
 * place et la taille de chaque objet, et leurs emplacements.
 */
interface Instances {
  /** Le premier prend la couleur de chaque objet. */
  readonly meshes: ReadonlyArray<InstancedMesh>;
  readonly slots: InstanceSlots;
  /** La plante dessinée par le code dont c'est un stade ; sinon rien. */
  readonly shape?: PlantShape;
}

/**
 * Une plante dessinée par le code : ses variantes, à chaque stade de leur
 * pousse, en deux maillages. Le premier prend la couleur de la plante, le
 * second celle que sa pousse lui donne.
 */
interface PlantShape {
  /** Ses formes, par variante puis par stade. */
  readonly forms: ReadonlyArray<ReadonlyArray<Instances>>;
  variantOf(cellIndex: number): number;
  stageOf(growthRatio: number): number;
  heightOf(cellSize: number, growthRatio: number, stature: number): number;
  /**
   * Met dans `first` et `second` les couleurs de ses deux maillages, pour
   * une plante de cette teinte à cette pousse.
   */
  paint(tint: Color, growthRatio: number, first: Color, second: Color): void;
}

/** Ce qui change d'une plante dessinée par le code à l'autre. */
type PlantShapeRules = Omit<PlantShape, "forms">;

/** Un arbre : son feuillage a sa couleur, son tronc verdit quand il est jeune. */
const TREE_RULES: PlantShapeRules = {
  variantOf: treeVariantOf,
  stageOf: treeStageOf,
  heightOf: treeHeight,
  paint(tint, growthRatio, foliage, trunk) {
    foliage.copy(tint);
    trunk.lerpColors(SPROUT_COLOR, TRUNK_COLOR, treeBarkAge(growthRatio));
  },
};

/**
 * Un champignon : son chapeau a sa couleur, pâle tant qu'il n'est pas
 * ouvert ; le reste garde les siennes.
 */
const MUSHROOM_RULES: PlantShapeRules = {
  variantOf: mushroomVariantOf,
  stageOf: mushroomStageOf,
  heightOf: mushroomHeight,
  paint(tint, growthRatio, cap, body) {
    cap
      .copy(tint)
      .lerp(
        WHITE,
        MUSHROOM_YOUNG_CAP_PALENESS * (1 - mushroomCapAge(growthRatio)),
      );
    body.copy(WHITE);
  },
};

/**
 * Une fleur : ses pétales ont sa couleur, pâles tant qu'elle est en bouton ;
 * le reste garde les siennes.
 */
const FLOWER_RULES: PlantShapeRules = {
  variantOf: flowerVariantOf,
  stageOf: flowerStageOf,
  heightOf: flowerHeight,
  paint(tint, growthRatio, petals, body) {
    petals
      .copy(tint)
      .lerp(
        BUD_COLOR,
        FLOWER_YOUNG_PETAL_PALENESS * (1 - flowerPetalAge(growthRatio)),
      );
    body.copy(WHITE);
  },
};

/**
 * Ce qui vit sur la carte : chaque plante, de la couleur de sa famille et de
 * la taille de sa pousse, sa barre de vie à la couleur de son équipe,
 * au-dessus d'elle les pastilles des comportements qu'elle porte, et un cône
 * par fixture (petit pour un point de départ, grand pour un arbre sacré,
 * clair tant que personne ne le tient).
 *
 * Les plantes de certaines familles ont une forme à elles, dessinée par le
 * code : un arbre (`TreeGenerator.ts`), un champignon
 * (`MushroomGenerator.ts`), une fleur (`FlowerGenerator.ts`). La carte en dessine quelques variantes, que
 * chaque case tourne et grandit à sa façon. Une telle plante change de forme
 * en poussant, d'un stade au suivant : de la tige à l'arbre fait, du bouton
 * au champignon ouvert, du bouton fermé à la fleur. Toute autre plante est un cube.
 *
 * Des maillages instanciés pour toute la carte : un pour les cubes, un pour
 * les cônes, deux par variante et par stade de chaque forme ; ceux qui n'ont
 * rien à montrer ne sont pas dessinés. Une mise à jour ne réécrit que les
 * cases qu'elle nomme ; entre deux, `advance` ne touche que les plantes qui
 * poussent. Rien n'est lu du monde ECS.
 */
export class CellsRenderer {
  readonly object: Object3D;
  /** Les plantes dessinées d'un cube. */
  private readonly plants: Instances;
  private readonly fixtures: Instances;
  /** Les plantes dessinées par le code, par famille. */
  private readonly shapes: ReadonlyMap<string, PlantShape>;
  /** Toutes les formes : cubes, cônes, puis arbres, champignons et fleurs. */
  private readonly all: ReadonlyArray<Instances>;
  /** La forme de ce qui est posé sur chaque case. */
  private readonly held = new Map<number, Instances>();
  /** Les formes dont une plante vient de pousser. */
  private readonly grownForms = new Set<Instances>();
  private readonly bars: LifeBars;
  /** Les pastilles des comportements ; la vue leur donne leurs icônes. */
  readonly badges: BehaviorBadges;
  private readonly barSlots = new InstanceSlots();
  private readonly growth = new GrowthAnimation();
  private readonly matrix = new Matrix4();
  private readonly scale = new Vector3();
  private readonly color = new Color();
  private readonly first = new Color();
  private readonly second = new Color();
  /** La teinte de la plante de chaque case : sa pousse la nuance. */
  private readonly tints: Uint32Array;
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
    this.plants = createInstances([
      createMesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), capacity),
    ]);
    this.fixtures = createInstances([
      createMesh(new ConeGeometry(1, 1, 24).translate(0, 0.5, 0), capacity),
    ]);
    this.tints = new Uint32Array(capacity);
    const trees = createShape(
      TREE_RULES,
      createTreeVariants().map((stages) =>
        // Le feuillage a ses teintes : elles nuancent la couleur de l'arbre.
        stages.map(({ foliage, trunk }) => [
          { geometry: foliage, shaded: true },
          { geometry: trunk, castShadow: TRUNKS_CAST_SHADOWS },
        ]),
      ),
      capacity,
    );
    const mushrooms = createShape(
      MUSHROOM_RULES,
      createMushroomVariants().map((stages) =>
        // Pied, lamelles et taches ont chacun leur couleur, sous le chapeau.
        stages.map(({ cap, body }) => [
          { geometry: cap },
          { geometry: body, shaded: true },
        ]),
      ),
      capacity,
    );
    const flowers = createShape(
      FLOWER_RULES,
      createFlowerVariants().map((stages) =>
        // Pétales et feuilles sont des lames : elles se voient des deux côtés.
        stages.map(({ petals, body }) => [
          { geometry: petals, shaded: true, doubleSided: true },
          { geometry: body, shaded: true, doubleSided: true },
        ]),
      ),
      capacity,
    );
    this.shapes = new Map([
      [TREE_FAMILY_ID, trees],
      [MUSHROOM_FAMILY_ID, mushrooms],
      [FLOWER_FAMILY_ID, flowers],
    ]);
    this.all = [
      this.plants,
      this.fixtures,
      ...trees.forms.flat(),
      ...mushrooms.forms.flat(),
      ...flowers.forms.flat(),
    ];
    this.bars = new LifeBars(capacity, display.cellSize);
    this.badges = new BehaviorBadges(display.cellSize);
    const group = new Group();
    group.add(...this.pickables, this.bars.object, this.badges.object);
    this.object = group;
  }

  /** Les maillages qu'un rayon peut toucher pour viser une case. */
  get pickables(): ReadonlyArray<InstancedMesh> {
    return this.all.flatMap(({ meshes }) => meshes);
  }

  /** L'index de la case de cette instance, touchée par un rayon. */
  cellIndexOf(mesh: Object3D, instanceId: number): number | undefined {
    const instances = this.all.find(({ meshes }) =>
      meshes.includes(mesh as InstancedMesh),
    );
    return instances?.slots.keyAt(instanceId);
  }

  /** Applique une mise à jour ; rend les index des cases réécrites. */
  applyUpdate(update: MapRenderUpdate): ReadonlyArray<number> {
    if (update.kind === "full") {
      const { revision, livingCells } = update.snapshot;
      // Au premier affichage, les plantes sont déjà là. Ensuite, une image
      // complète (couleurs, équipe regardée) n'interrompt aucune pousse.
      const first = this.lastRevision < 0;
      this.clear();
      this.growth.retain(
        new Set(livingCells.map((cell) => this.indexOf(cell))),
      );
      this.lastRevision = revision;
      return livingCells.map((cell) => this.write(cell, first));
    }
    if (update.delta.revision <= this.lastRevision) return [];
    this.lastRevision = update.delta.revision;
    return update.delta.changedCells.map((cell) => this.write(cell));
  }

  /**
   * Fait pousser les plantes pendant ce nombre de cycles : leur cube ou leur
   * forme, et au-dessus leur barre et leurs pastilles.
   */
  advance(cycles: number): void {
    if (this.growth.movingCount === 0) return;
    const { cellSize } = this.display;
    this.growth.advance(cycles, (index, growthRatio) => {
      const form = this.grownFormOf(index, growthRatio);
      const height = this.placePlant(form, index, growthRatio);
      const slot = form.slots.slotOf(index)!;
      for (const mesh of form.meshes) mesh.setMatrixAt(slot, this.matrix);
      this.paint(form, slot, this.tints[index]!, growthRatio);
      this.grownForms.add(form);
      const altitude = lifeBarAltitude(cellSize, growthRatio, height);
      this.bars.setAltitude(this.barSlots.slotOf(index)!, altitude);
      this.badges.setAltitude(index, altitude);
    });
    for (const form of this.grownForms) this.touch(form);
    this.grownForms.clear();
  }

  destroy(): void {
    for (const mesh of this.pickables) {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
      mesh.dispose();
    }
    this.bars.destroy();
    this.badges.destroy();
  }

  private clear(): void {
    for (const instances of this.all) {
      instances.slots.clear();
      this.touch(instances);
    }
    this.held.clear();
    this.barSlots.clear();
    this.bars.count = 0;
    this.badges.clear();
  }

  /** Réécrit une case : ce qui y était s'en va, ce qui y vit s'y pose. */
  private write(cell: CellVisualState, alreadyThere = false): number {
    const index = this.indexOf(cell);
    const growthRatio =
      cell.alive && cell.kind === "plant"
        ? this.growth.update(index, cell, alreadyThere)
        : 1;
    const target = cell.alive ? this.formOf(cell, index, growthRatio) : null;
    // Une case qui change de forme ou se vide rend son ancien emplacement.
    const held = this.held.get(index);
    if (held && held !== target) this.release(held, index);
    if (target) this.held.set(index, target);
    else this.held.delete(index);
    if (!cell.alive || cell.kind !== "plant") {
      this.releaseBar(index);
      this.badges.release(index);
      this.growth.remove(index);
    }
    if (!target) return index;

    const center = this.display.cellCenter(cell.x, cell.y);
    const { cellSize } = this.display;
    if (cell.kind === "plant") {
      const height = this.placePlant(target, index, growthRatio);
      this.color.setHex(
        this.teamColors
          ? (cell.teamColor ?? cell.essenceColor)
          : cell.essenceColor,
      );
      const barAnchor = {
        x: center.x,
        y: lifeBarAltitude(cellSize, growthRatio, height),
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
    for (const mesh of target.meshes) mesh.setMatrixAt(slot, this.matrix);
    this.tints[index] = this.color.getHex();
    this.paint(target, slot, this.tints[index]!, growthRatio);
    this.touch(target);
    return index;
  }

  /**
   * La forme de cette cellule : un cône, la forme de sa famille au stade de
   * sa pousse, ou un cube.
   */
  private formOf(
    cell: CellVisualState,
    index: number,
    growthRatio: number,
  ): Instances {
    if (cell.kind !== "plant") return this.fixtures;
    const shape = cell.familyId ? this.shapes.get(cell.familyId) : undefined;
    return shape ? stageOf(shape, index, growthRatio) : this.plants;
  }

  /**
   * La forme de la plante de cette case, qui vient de pousser : passée au
   * stade suivant, elle y emmène sa place.
   */
  private grownFormOf(index: number, growthRatio: number): Instances {
    const held = this.held.get(index)!;
    if (!held.shape) return held;
    const next = stageOf(held.shape, index, growthRatio);
    if (next === held) return held;
    this.release(held, index);
    next.slots.acquire(index);
    this.held.set(index, next);
    return next;
  }

  /** Donne ses couleurs à cet objet : celle de sa teinte, à cette pousse. */
  private paint(
    form: Instances,
    slot: number,
    tint: number,
    growthRatio: number,
  ): void {
    const [first, second] = form.meshes;
    this.color.setHex(tint);
    if (!form.shape) {
      first!.setColorAt(slot, this.color);
      return;
    }
    form.shape.paint(this.color, growthRatio, this.first, this.second);
    first!.setColorAt(slot, this.first);
    second!.setColorAt(slot, this.second);
  }

  private indexOf({ x, y }: Readonly<{ x: number; y: number }>): number {
    return y * this.grid.width + x;
  }

  /**
   * Met dans `matrix` la plante de cette case, de cette forme, à cette
   * pousse ; rend sa hauteur.
   */
  private placePlant(
    form: Instances,
    index: number,
    growthRatio: number,
  ): number {
    const x = index % this.grid.width;
    const center = this.display.cellCenter(x, (index - x) / this.grid.width);
    const { cellSize } = this.display;
    if (!form.shape) {
      const side = plantSide(cellSize, growthRatio);
      this.matrix
        .makeScale(side, side, side)
        .setPosition(center.x, 0, center.y);
      return side;
    }
    // Sa géométrie est haute de 1 : sa taille est donc sa hauteur.
    const { angle, stature } = plantTwistOf(index);
    const height = form.shape.heightOf(cellSize, growthRatio, stature);
    this.matrix
      .makeRotationY(angle)
      .scale(this.scale.setScalar(height))
      .setPosition(center.x, 0, center.y);
    return height;
  }

  private release(instances: Instances, index: number): void {
    const move = instances.slots.release(index);
    if (!move) return;
    if (move.movedFrom !== null) {
      for (const mesh of instances.meshes) {
        mesh.getMatrixAt(move.movedFrom, this.matrix);
        mesh.setMatrixAt(move.freed, this.matrix);
        mesh.getColorAt(move.movedFrom, this.color);
        mesh.setColorAt(move.freed, this.color);
      }
    }
    this.touch(instances);
  }

  private releaseBar(index: number): void {
    const move = this.barSlots.release(index);
    if (!move) return;
    if (move.movedFrom !== null) this.bars.copy(move.movedFrom, move.freed);
    this.bars.count = this.barSlots.count;
  }

  /** Ces maillages ont changé : à renvoyer à la carte graphique. */
  private touch({ meshes, slots }: Instances): void {
    for (const mesh of meshes) {
      mesh.count = slots.count;
      // Sans rien à montrer, il ne coûte pas même un appel de dessin.
      mesh.visible = slots.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      // La sphère englobante sert à la visée : elle n'est plus à jour.
      mesh.boundingSphere = null;
      mesh.boundingBox = null;
    }
  }
}

/** Une forme et ses maillages : le premier prend la couleur de chaque objet. */
function createInstances(
  meshes: ReadonlyArray<InstancedMesh>,
  shape?: PlantShape,
): Instances {
  return { meshes, slots: new InstanceSlots(), shape };
}

/** L'un des deux maillages d'un stade d'une plante dessinée par le code. */
interface ShapePart {
  readonly geometry: BufferGeometry;
  readonly shaded?: boolean;
  readonly castShadow?: boolean;
  /** Une lame sans épaisseur : elle se dessine des deux côtés. */
  readonly doubleSided?: boolean;
}

/**
 * Une plante dessinée par le code et ses maillages, vides. Chaque variante
 * n'a de place que pour les cases de la carte qui la prennent.
 */
function createShape(
  rules: PlantShapeRules,
  parts: ReadonlyArray<ReadonlyArray<ReadonlyArray<ShapePart>>>,
  capacity: number,
): PlantShape {
  const tilesOf = new Array<number>(parts.length).fill(0);
  for (let index = 0; index < capacity; index++) {
    tilesOf[rules.variantOf(index)]! += 1;
  }
  const forms: Instances[][] = [];
  const shape: PlantShape = { ...rules, forms };
  parts.forEach((stages, variant) => {
    const tiles = Math.max(1, tilesOf[variant]!);
    forms.push(
      stages.map((stage) =>
        createInstances(
          stage.map(({ geometry, shaded, castShadow, doubleSided }) => {
            const mesh = createMesh(geometry, tiles, shaded);
            if (doubleSided) {
              (mesh.material as MeshStandardMaterial).side = DoubleSide;
            }
            mesh.castShadow = castShadow ?? true;
            return mesh;
          }),
          shape,
        ),
      ),
    );
  });
  return shape;
}

/** La forme de la plante de cette case, au stade de cette pousse. */
function stageOf(
  shape: PlantShape,
  index: number,
  growthRatio: number,
): Instances {
  return shape.forms[shape.variantOf(index)]![shape.stageOf(growthRatio)]!;
}

/**
 * Un maillage instancié, vide. `shaded` : sa géométrie porte une teinte par
 * sommet, qui nuance la couleur de chaque instance.
 */
function createMesh(
  geometry: BufferGeometry,
  capacity: number,
  shaded = false,
): InstancedMesh {
  const mesh = new InstancedMesh(
    geometry,
    new MeshStandardMaterial({
      roughness: 0.65,
      metalness: 0,
      vertexColors: shaded,
    }),
    capacity,
  );
  mesh.count = 0;
  mesh.visible = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Les instances sont partout sur la carte : rien à écarter d'un bloc.
  mesh.frustumCulled = false;
  // La couleur de chaque instance existe dès le départ, même sans instance.
  mesh.setColorAt(0, new Color(0xffffff));
  return mesh;
}
