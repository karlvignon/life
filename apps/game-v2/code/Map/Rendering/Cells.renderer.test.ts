import {
  Color,
  DoubleSide,
  FrontSide,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  type MeshStandardMaterial,
  Quaternion,
  Vector3,
  type InstancedMesh,
} from "three";
import { describe, expect, it } from "vitest";
import type { BehaviorDisplay } from "@/shared/content/behaviorDisplay";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import type {
  CellVisualKind,
  CellVisualState,
  MapRenderUpdate,
} from "@/client/code/Map/Types/Render.type";
import {
  deadCellVisualState,
  livingCellVisualState,
} from "@/client/code/Map/Utilities/RenderState";
import {
  fixtureShape,
  flowerHeight,
  lifeBarAltitude,
  mushroomHeight,
  plantSide,
  treeHeight,
} from "./CellShape";
import { CellsRenderer } from "./Cells.renderer";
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
  FLOWER_STAGE_COUNT,
  FLOWER_VARIANT_COUNT,
  flowerPetalAge,
  flowerStageOf,
  flowerVariantOf,
} from "./FlowerGenerator";
import {
  MUSHROOM_STAGE_COUNT,
  MUSHROOM_VARIANT_COUNT,
  mushroomCapAge,
  mushroomStageOf,
  mushroomVariantOf,
} from "./MushroomGenerator";
import { plantTwistOf } from "./PlantGeometry";
import {
  TREE_STAGE_COUNT,
  TREE_VARIANT_COUNT,
  treeBarkAge,
  treeStageOf,
  treeTwistOf,
  treeVariantOf,
} from "./TreeGenerator";

const GRID = { width: 6, height: 5 };
const CELL_SIZE = 2;
const MOSS = 0x16a34a;
const BARK = 0x8b4513;
const BLUE = 0x3b82f6;
const RED = 0xef4444;

interface PlantSeed {
  readonly essenceColor?: number;
  readonly teamColor?: number | null;
  readonly lifeRatio?: number;
  readonly growthRatio?: number;
  readonly nextGrowthRatio?: number;
  readonly behaviorDisplays?: ReadonlyArray<BehaviorDisplay>;
}

function plant(x: number, y: number, seed: PlantSeed = {}): CellVisualState {
  const essenceColor = seed.essenceColor ?? MOSS;
  return livingCellVisualState(
    x,
    y,
    essenceColor,
    seed.lifeRatio ?? 1,
    seed.growthRatio ?? 1,
    null,
    { kind: "plant", essenceColor, teamColor: seed.teamColor ?? null },
    seed.behaviorDisplays,
    seed.nextGrowthRatio,
  );
}

function fixture(
  x: number,
  y: number,
  kind: Exclude<CellVisualKind, "plant">,
  teamColor: number | null = null,
): CellVisualState {
  return livingCellVisualState(x, y, MOSS, 1, 1, null, {
    kind,
    essenceColor: MOSS,
    teamColor,
  });
}

function full(revision: number, ...cells: CellVisualState[]): MapRenderUpdate {
  return {
    kind: "full",
    snapshot: {
      revision,
      gridWidth: GRID.width,
      gridHeight: GRID.height,
      cellSize: CELL_SIZE,
      livingCells: cells,
    },
  };
}

function delta(revision: number, ...cells: CellVisualState[]): MapRenderUpdate {
  return { kind: "delta", delta: { revision, changedCells: cells } };
}

const indexOf = ({ x, y }: { x: number; y: number }) => y * GRID.width + x;

/** Ce qu'une instance montre : où, à quelle taille, de quelle couleur. */
interface Drawn {
  readonly position: { x: number; y: number; z: number };
  readonly scale: { x: number; y: number; z: number };
  readonly color: Color;
}

function setup(kind: "square" | "hex" = "square") {
  const display = createMapDisplay(kind, CELL_SIZE);
  const cells = new CellsRenderer(display, GRID);
  const [plants, fixtures] = cells.pickables as [InstancedMesh, InstancedMesh];
  const bars = cells.object.children.find(
    (child): child is Mesh<InstancedBufferGeometry> =>
      child instanceof Mesh &&
      child.geometry instanceof InstancedBufferGeometry,
  )!;

  /** Les instances dessinées d'un maillage, par index de case. */
  const drawnBy = (mesh: InstancedMesh): Map<number, Drawn> => {
    const drawn = new Map<number, Drawn>();
    const matrix = new Matrix4();
    for (let slot = 0; slot < mesh.count; slot++) {
      mesh.getMatrixAt(slot, matrix);
      const color = new Color();
      mesh.getColorAt(slot, color);
      drawn.set(cells.cellIndexOf(mesh, slot)!, {
        position: new Vector3().setFromMatrixPosition(matrix),
        scale: new Vector3().setFromMatrixScale(matrix),
        color,
      });
    }
    return drawn;
  };

  return {
    display,
    cells,
    plants,
    fixtures,
    drawnPlants: () => drawnBy(plants),
    drawnFixtures: () => drawnBy(fixtures),
    /** Les barres de vie dessinées : ancrage, part de vie, teinte. */
    drawnBars() {
      const { geometry } = bars;
      const anchors = geometry.getAttribute("anchor");
      const ratios = geometry.getAttribute("ratio");
      const tints = geometry.getAttribute("tint");
      return Array.from({ length: geometry.instanceCount }, (_, slot) => ({
        anchor: {
          x: anchors.getX(slot),
          y: anchors.getY(slot),
          z: anchors.getZ(slot),
        },
        ratio: ratios.getX(slot),
        tint: new Color(tints.getX(slot), tints.getY(slot), tints.getZ(slot)),
      }));
    },
    /** Point du sol au centre de cette case. */
    groundOf({ x, y }: { x: number; y: number }) {
      const center = display.cellCenter(x, y);
      return { x: center.x, y: 0, z: center.y };
    },
  };
}

function expectColor(actual: Color, hex: number): void {
  const expected = new Color(hex);
  expect(actual.r).toBeCloseTo(expected.r, 5);
  expect(actual.g).toBeCloseTo(expected.g, 5);
  expect(actual.b).toBeCloseTo(expected.b, 5);
}

/** Les trois canaux d'une couleur, comme les axes d'un point. */
function channelsOf({ r, g, b }: Color): { x: number; y: number; z: number } {
  return { x: r, y: g, z: b };
}

function expectVector(
  actual: { x: number; y: number; z: number },
  expected: { x: number; y: number; z: number },
): void {
  expect(actual.x).toBeCloseTo(expected.x, 5);
  expect(actual.y).toBeCloseTo(expected.y, 5);
  expect(actual.z).toBeCloseTo(expected.z, 5);
}

describe("CellsRenderer", () => {
  it("draws nothing before the first update", () => {
    const { plants, fixtures, drawnBars } = setup();

    expect(plants.count).toBe(0);
    expect(fixtures.count).toBe(0);
    expect(drawnBars()).toEqual([]);
  });

  it("puts the badges of a plant over its life bar, and takes them away with it", () => {
    const { cells } = setup();
    const SKULL: BehaviorDisplay = { icon: "skull", color: RED };
    const MUTE: BehaviorDisplay = { icon: "mute", color: BLUE };
    const badgeAnchors = () => {
      const { geometry } = cells.badges.object as Mesh<InstancedBufferGeometry>;
      const anchors = geometry.getAttribute("anchor");
      return Array.from({ length: geometry.instanceCount }, (_, slot) => ({
        x: anchors.getX(slot),
        y: anchors.getY(slot),
        z: anchors.getZ(slot),
      }));
    };
    const armed = { growthRatio: 0.5, behaviorDisplays: [SKULL, MUTE] };

    cells.applyUpdate(full(1, plant(1, 1, armed), plant(2, 1)));
    expect(cells.badges.count).toBe(2);
    const center = createMapDisplay("square", CELL_SIZE).cellCenter(1, 1);
    for (const anchor of badgeAnchors()) {
      expectVector(anchor, {
        x: center.x,
        y: lifeBarAltitude(CELL_SIZE, 0.5),
        z: center.y,
      });
    }

    // Elles montent avec la plante qui pousse, sans se multiplier.
    cells.applyUpdate(delta(2, plant(1, 1, { ...armed, growthRatio: 1 })));
    cells.advance(0.5);
    for (const { y } of badgeAnchors()) {
      expect(y).toBeCloseTo(lifeBarAltitude(CELL_SIZE, 0.75));
    }
    cells.advance(0.5);
    expect(cells.badges.count).toBe(2);
    expect(badgeAnchors()[0]!.y).toBeCloseTo(lifeBarAltitude(CELL_SIZE, 1));

    cells.applyUpdate(delta(3, deadCellVisualState(1, 1)));
    expect(cells.badges.count).toBe(0);

    // Une image complète repart de zéro.
    cells.applyUpdate(delta(4, plant(1, 1, armed)));
    cells.applyUpdate(full(5, plant(2, 1, { behaviorDisplays: [MUTE] })));
    expect(cells.badges.count).toBe(1);

    // Une fixture prend la case : rien ne reste de la plante.
    cells.applyUpdate(delta(6, fixture(2, 1, "spawn")));
    expect(cells.badges.count).toBe(0);
  });

  it("draws a cube per plant and a cone per fixture on a full update", () => {
    const game = setup();
    const living = [
      plant(1, 1),
      plant(4, 2),
      fixture(0, 0, "spawn", BLUE),
      plant(2, 3),
      fixture(5, 4, "sacred-tree"),
    ];

    const written = game.cells.applyUpdate(full(1, ...living));

    expect(game.plants.count).toBe(3);
    expect(game.fixtures.count).toBe(2);
    expect(written).toEqual(living.map(indexOf));
    expect([...game.drawnPlants().keys()].sort()).toEqual(
      [living[0]!, living[1]!, living[3]!].map(indexOf).sort(),
    );
    expect([...game.drawnFixtures().keys()].sort()).toEqual(
      [living[2]!, living[4]!].map(indexOf).sort(),
    );
  });

  it.each(["square", "hex"] as const)(
    "stands each plant on the centre of its %s cell, at the size of its growth and the color of its essence",
    (kind) => {
      const game = setup(kind);
      const young = plant(1, 1, { essenceColor: BARK, growthRatio: 0.25 });
      const adult = plant(4, 3, { essenceColor: MOSS });

      game.cells.applyUpdate(full(1, young, adult));

      for (const cell of [young, adult]) {
        const drawn = game.drawnPlants().get(indexOf(cell))!;
        const side = plantSide(CELL_SIZE, cell.growthRatio);
        // Posée sur la dalle : sa base est à la hauteur 0.
        expectVector(drawn.position, game.groundOf(cell));
        expectVector(drawn.scale, { x: side, y: side, z: side });
        expectColor(drawn.color, cell.essenceColor);
      }
    },
  );

  it.each(["square", "hex"] as const)(
    "stands each fixture on the centre of its %s cell, in the color of its team or pale without one",
    (kind) => {
      const game = setup(kind);
      const spawn = fixture(1, 1, "spawn", RED);
      const tree = fixture(4, 3, "sacred-tree");

      game.cells.applyUpdate(full(1, spawn, tree));

      for (const cell of [spawn, tree]) {
        const drawn = game.drawnFixtures().get(indexOf(cell))!;
        const { radius, height } = fixtureShape(
          cell.kind as Exclude<CellVisualKind, "plant">,
          CELL_SIZE,
        );
        expectVector(drawn.position, game.groundOf(cell));
        expectVector(drawn.scale, { x: radius, y: height, z: radius });
        expectColor(drawn.color, cell.teamColor ?? NEUTRAL_FIXTURE_COLOR);
      }
    },
  );

  it("gives each plant, and no fixture, a life bar above it in the color of its team", () => {
    const game = setup();
    const hurt = plant(1, 1, { teamColor: BLUE, lifeRatio: 0.4 });
    const young = plant(4, 3, { growthRatio: 0.25 });

    game.cells.applyUpdate(full(1, hurt, fixture(0, 0, "spawn", BLUE), young));

    const bars = game.drawnBars();
    expect(bars).toHaveLength(2);
    for (const cell of [hurt, young]) {
      const ground = game.groundOf(cell);
      const bar = bars.find(
        ({ anchor }) =>
          Math.abs(anchor.x - ground.x) < 1e-5 &&
          Math.abs(anchor.z - ground.z) < 1e-5,
      )!;
      expect(bar.anchor.y).toBeCloseTo(
        lifeBarAltitude(CELL_SIZE, cell.growthRatio),
        5,
      );
      expect(bar.anchor.y).toBeGreaterThan(
        plantSide(CELL_SIZE, cell.growthRatio),
      );
      expect(bar.ratio).toBeCloseTo(cell.lifeRatio, 5);
      expectColor(bar.tint, cell.teamColor ?? LIFE_BAR_NEUTRAL_COLOR);
    }
  });

  it("paints each plant in the color of its family, whatever its team", () => {
    const game = setup();
    const moss = plant(1, 1, { essenceColor: MOSS, teamColor: BLUE });
    const bark = plant(2, 1, { essenceColor: BARK, teamColor: RED });

    game.cells.applyUpdate(full(1, moss, bark));

    const drawn = game.drawnPlants();
    expectColor(drawn.get(indexOf(moss))!.color, MOSS);
    expectColor(drawn.get(indexOf(bark))!.color, BARK);
  });

  it("paints each plant in the color of its team when asked to, and the teamless ones in that of their family", () => {
    const game = setup();
    const blue = plant(1, 1, { essenceColor: MOSS, teamColor: BLUE });
    const red = plant(2, 1, { essenceColor: MOSS, teamColor: RED });
    const wild = plant(3, 1, { essenceColor: BARK });
    const tree = fixture(0, 0, "sacred-tree", RED);

    game.cells.teamColors = true;
    game.cells.applyUpdate(full(1, blue, red, wild, tree));

    const drawn = game.drawnPlants();
    expectColor(drawn.get(indexOf(blue))!.color, BLUE);
    expectColor(drawn.get(indexOf(red))!.color, RED);
    expectColor(drawn.get(indexOf(wild))!.color, BARK);
    // Une fixture a toujours la couleur de qui la tient.
    expectColor(game.drawnFixtures().get(indexOf(tree))!.color, RED);
  });

  it("gives the plants their family colors back on the update that follows", () => {
    const game = setup();
    const blue = plant(1, 1, { essenceColor: MOSS, teamColor: BLUE });
    game.cells.teamColors = true;
    game.cells.applyUpdate(full(1, blue));

    game.cells.teamColors = false;
    game.cells.applyUpdate(full(2, blue));

    expectColor(game.drawnPlants().get(indexOf(blue))!.color, MOSS);
  });

  it("replaces everything on a new full update", () => {
    const game = setup();
    game.cells.applyUpdate(
      full(1, plant(1, 1), plant(2, 2), fixture(0, 0, "spawn")),
    );

    game.cells.applyUpdate(full(2, plant(3, 3)));

    expect(game.plants.count).toBe(1);
    expect(game.fixtures.count).toBe(0);
    expect([...game.drawnPlants().keys()]).toEqual([indexOf({ x: 3, y: 3 })]);
    expect(game.drawnBars()).toHaveLength(1);
  });

  it("rewrites only the cells a delta names", () => {
    const game = setup();
    const kept = [plant(1, 1), plant(4, 2, { essenceColor: BARK })];
    const growing = plant(2, 3, { growthRatio: 0.25, lifeRatio: 0.5 });
    game.cells.applyUpdate(
      full(1, ...kept, growing, fixture(0, 0, "spawn", BLUE)),
    );
    const before = game.drawnPlants();
    const fixturesBefore = game.drawnFixtures();
    const grown = plant(2, 3, { growthRatio: 0.75, lifeRatio: 0.9 });
    const born = plant(5, 0);

    const written = game.cells.applyUpdate(delta(2, grown, born));
    game.cells.advance(1);

    expect(written).toEqual([grown, born].map(indexOf));
    const after = game.drawnPlants();
    expect(game.plants.count).toBe(4);
    for (const cell of kept) {
      expect(after.get(indexOf(cell))).toEqual(before.get(indexOf(cell)));
    }
    expect(game.drawnFixtures()).toEqual(fixturesBefore);
    const side = plantSide(CELL_SIZE, grown.growthRatio);
    expectVector(after.get(indexOf(grown))!.scale, {
      x: side,
      y: side,
      z: side,
    });
    expectVector(after.get(indexOf(born))!.position, game.groundOf(born));
    // La barre de la plante qui a poussé suit : plus haute, plus pleine.
    const ratios = game.drawnBars().map(({ ratio }) => ratio);
    expect(ratios).toHaveLength(4);
    expect(ratios.filter((ratio) => Math.abs(ratio - 0.9) < 1e-5)).toHaveLength(
      1,
    );
    expect(ratios.some((ratio) => Math.abs(ratio - 0.5) < 1e-5)).toBe(false);
  });

  it("frees the slot of a dead plant, and still knows the cell of every other", () => {
    const game = setup();
    const dying = plant(1, 1, { essenceColor: MOSS });
    const middle = plant(4, 2, { essenceColor: BARK, lifeRatio: 0.6 });
    // La dernière entrée : c'est elle qui viendra dans le trou.
    const last = plant(2, 3, {
      essenceColor: BARK,
      teamColor: RED,
      growthRatio: 0.5,
      lifeRatio: 0.3,
    });
    game.cells.applyUpdate(full(1, dying, middle, last));
    const before = game.drawnPlants();

    game.cells.applyUpdate(delta(2, deadCellVisualState(dying.x, dying.y)));

    expect(game.plants.count).toBe(2);
    const after = game.drawnPlants();
    expect([...after.keys()].sort()).toEqual(
      [middle, last].map(indexOf).sort(),
    );
    // Chacune est restée ce qu'elle était, y compris celle qui a changé de place.
    for (const cell of [middle, last]) {
      expect(after.get(indexOf(cell))).toEqual(before.get(indexOf(cell)));
      expectVector(after.get(indexOf(cell))!.position, game.groundOf(cell));
    }
    // L'emplacement libéré n'est plus à personne.
    expect(game.cells.cellIndexOf(game.plants, 2)).toBeUndefined();
    // Sa barre de vie part avec elle ; les autres gardent la leur.
    const bars = game.drawnBars();
    expect(bars.map(({ ratio }) => ratio.toFixed(3)).sort()).toEqual(
      [middle, last].map(({ lifeRatio }) => lifeRatio.toFixed(3)).sort(),
    );
    const lastBar = bars.find(
      ({ ratio }) => Math.abs(ratio - last.lifeRatio) < 1e-5,
    )!;
    expectVector(lastBar.anchor, {
      ...game.groundOf(last),
      y: lifeBarAltitude(CELL_SIZE, last.growthRatio),
    });
    expectColor(lastBar.tint, RED);
  });

  it("ignores the death of a cell that was already empty", () => {
    const game = setup();
    game.cells.applyUpdate(full(1, plant(1, 1), fixture(0, 0, "spawn")));

    const written = game.cells.applyUpdate(delta(2, deadCellVisualState(3, 3)));

    expect(written).toEqual([indexOf({ x: 3, y: 3 })]);
    expect(game.plants.count).toBe(1);
    expect(game.fixtures.count).toBe(1);
  });

  it("moves a cell from one mesh to the other when a plant becomes a fixture", () => {
    const game = setup();
    const changing = plant(1, 1, { teamColor: BLUE });
    const other = plant(4, 2, { essenceColor: BARK });
    game.cells.applyUpdate(full(1, changing, other));

    game.cells.applyUpdate(delta(2, fixture(1, 1, "sacred-tree", BLUE)));

    expect(game.plants.count).toBe(1);
    expect(game.fixtures.count).toBe(1);
    expect([...game.drawnPlants().keys()]).toEqual([indexOf(other)]);
    expect([...game.drawnFixtures().keys()]).toEqual([indexOf(changing)]);
    expectVector(
      game.drawnPlants().get(indexOf(other))!.position,
      game.groundOf(other),
    );
    // Une fixture n'a pas de barre de vie : il ne reste que celle de la plante.
    expect(game.drawnBars()).toHaveLength(1);

    // Et retour : la fixture redevient une plante.
    game.cells.applyUpdate(delta(3, plant(1, 1)));
    expect(game.plants.count).toBe(2);
    expect(game.fixtures.count).toBe(0);
    expect(game.drawnBars()).toHaveLength(2);
  });

  it("frees the slot of a fixture that goes away", () => {
    const game = setup();
    const gone = fixture(0, 0, "spawn", BLUE);
    const tree = fixture(5, 4, "sacred-tree", RED);
    game.cells.applyUpdate(full(1, gone, tree));

    game.cells.applyUpdate(delta(2, deadCellVisualState(gone.x, gone.y)));

    expect(game.fixtures.count).toBe(1);
    const drawn = game.drawnFixtures().get(indexOf(tree))!;
    expectVector(drawn.position, game.groundOf(tree));
    expectColor(drawn.color, RED);
  });

  it("ignores a delta of a revision it has already drawn", () => {
    const game = setup();
    game.cells.applyUpdate(full(3, plant(1, 1)));

    // Aussi vieux que l'image complète, ou plus : déjà dedans.
    expect(game.cells.applyUpdate(delta(3, plant(2, 2)))).toEqual([]);
    expect(game.cells.applyUpdate(delta(2, deadCellVisualState(1, 1)))).toEqual(
      [],
    );
    expect(game.plants.count).toBe(1);

    expect(game.cells.applyUpdate(delta(4, plant(2, 2)))).toEqual([
      indexOf({ x: 2, y: 2 }),
    ]);
    expect(game.cells.applyUpdate(delta(4, plant(3, 3)))).toEqual([]);
    expect(game.plants.count).toBe(2);
  });

  describe("growth", () => {
    const sideOf = (game: ReturnType<typeof setup>, cell: CellVisualState) =>
      game.drawnPlants().get(indexOf(cell))!.scale.x;
    const young = (x: number, y: number, seed: PlantSeed = {}) =>
      plant(x, y, { growthRatio: 0.25, nextGrowthRatio: 0.5, ...seed });

    it("grows a plant between two updates, its life bar with it", () => {
      const game = setup();
      const cell = young(1, 1);
      const adult = plant(4, 2);
      game.cells.applyUpdate(full(1, cell, adult));

      for (const [cycles, ratio] of [
        [0.4, 0.35],
        [0.4, 0.45],
        [0.4, 0.5],
        [5, 0.5],
      ] as const) {
        game.cells.advance(cycles);
        expect(sideOf(game, cell)).toBeCloseTo(plantSide(CELL_SIZE, ratio), 5);
        expect(sideOf(game, adult)).toBeCloseTo(plantSide(CELL_SIZE, 1), 5);
        expect(
          game.drawnBars().map(({ anchor }) => anchor.y.toFixed(4)),
        ).toEqual(
          [ratio, 1].map((r) => lifeBarAltitude(CELL_SIZE, r).toFixed(4)),
        );
        expectVector(
          game.drawnPlants().get(indexOf(cell))!.position,
          game.groundOf(cell),
        );
      }
    });

    it("brings a new plant out of its smallest size", () => {
      const game = setup();
      game.cells.applyUpdate(full(1));
      const cell = young(3, 2);

      game.cells.applyUpdate(delta(2, cell));
      expect(sideOf(game, cell)).toBeCloseTo(plantSide(CELL_SIZE, 0), 5);

      // Morte puis remplacée : la suivante naît à son tour.
      game.cells.advance(1);
      game.cells.applyUpdate(delta(3, deadCellVisualState(3, 2)));
      game.cells.advance(0.5);
      game.cells.applyUpdate(delta(4, cell));
      expect(sideOf(game, cell)).toBeCloseTo(plantSide(CELL_SIZE, 0), 5);
    });

    it("keeps growing the right plants when another one dies", () => {
      const game = setup();
      const dying = young(1, 1);
      const last = young(2, 3);
      game.cells.applyUpdate(full(1, dying, plant(4, 2), last));
      game.cells.advance(0.5);

      game.cells.applyUpdate(delta(2, deadCellVisualState(1, 1)));
      game.cells.advance(0.5);

      expect(game.plants.count).toBe(2);
      expect(sideOf(game, last)).toBeCloseTo(plantSide(CELL_SIZE, 0.5), 5);
    });

    it("does not interrupt the growth on another full update", () => {
      const game = setup();
      const cell = young(1, 1);
      const gone = young(2, 1);
      game.cells.applyUpdate(full(1, cell, gone));
      game.cells.advance(0.5);

      game.cells.applyUpdate(full(2, cell));
      expect(sideOf(game, cell)).toBeCloseTo(plantSide(CELL_SIZE, 0.375), 5);
      game.cells.advance(0.5);
      expect(sideOf(game, cell)).toBeCloseTo(plantSide(CELL_SIZE, 0.5), 5);

      // Celle que l'image complète ne nomme plus a été oubliée.
      game.cells.applyUpdate(delta(3, gone));
      expect(sideOf(game, gone)).toBeCloseTo(plantSide(CELL_SIZE, 0), 5);
    });
  });

  it("knows no cell for a mesh that is not its own", () => {
    const game = setup();
    game.cells.applyUpdate(full(1, plant(1, 1)));

    expect(game.cells.cellIndexOf(new Mesh(), 0)).toBeUndefined();
    expect(game.cells.cellIndexOf(game.fixtures, 0)).toBeUndefined();
    expect(game.cells.cellIndexOf(game.plants, 0)).toBe(
      indexOf({ x: 1, y: 1 }),
    );
  });
});

describe("CellsRenderer trees", () => {
  function tree(x: number, y: number, seed: PlantSeed = {}): CellVisualState {
    return { ...plant(x, y, seed), familyId: "tree" };
  }

  function setupTrees() {
    const game = setup();
    const { cells } = game;
    const treeMeshes = cells.pickables.slice(
      2,
      2 + 2 * TREE_VARIANT_COUNT * TREE_STAGE_COUNT,
    );
    /** Le feuillage et le tronc des arbres de cette case, à ce stade. */
    const meshesAt = (cell: { x: number; y: number }, stage: number) => {
      const at = 2 * (treeVariantOf(indexOf(cell)) * TREE_STAGE_COUNT + stage);
      return { foliage: treeMeshes[at]!, trunk: treeMeshes[at + 1]! };
    };
    return {
      ...game,
      treeMeshes,
      meshesAt,
      /** Nombre d'arbres dessinés, toutes variantes et tous stades confondus. */
      treeCount: () =>
        treeMeshes.reduce((total, mesh) => total + mesh.count, 0) / 2,
      /** L'arbre dessiné sur cette case : son stade, son feuillage, son tronc. */
      drawnTree(cell: { x: number; y: number }) {
        for (let stage = 0; stage < TREE_STAGE_COUNT; stage++) {
          const { foliage, trunk } = meshesAt(cell, stage);
          for (let slot = 0; slot < foliage.count; slot++) {
            if (cells.cellIndexOf(foliage, slot) !== indexOf(cell)) continue;
            const foliageMatrix = new Matrix4();
            const trunkMatrix = new Matrix4();
            foliage.getMatrixAt(slot, foliageMatrix);
            trunk.getMatrixAt(slot, trunkMatrix);
            const color = new Color();
            const trunkColor = new Color();
            foliage.getColorAt(slot, color);
            trunk.getColorAt(slot, trunkColor);
            const position = new Vector3();
            const turn = new Quaternion();
            const scale = new Vector3();
            foliageMatrix.decompose(position, turn, scale);
            return {
              stage,
              foliageMatrix,
              trunkMatrix,
              position,
              turn,
              scale,
              color,
              trunkColor,
            };
          }
        }
        return undefined;
      },
    };
  }

  /** Deux cases de la grille dont les arbres sont de la même variante. */
  function twoTilesOfOneVariant(): [
    { x: number; y: number },
    { x: number; y: number },
  ] {
    const tiles = Array.from({ length: GRID.width * GRID.height }, (_, at) => ({
      x: at % GRID.width,
      y: Math.floor(at / GRID.width),
    }));
    for (const first of tiles) {
      const second = tiles.find(
        (tile) =>
          tile !== first &&
          treeVariantOf(indexOf(tile)) === treeVariantOf(indexOf(first)),
      );
      if (second) return [first, second];
    }
    throw new Error("no two tiles share a tree variant");
  }

  it("has two meshes per tree variant and stage, after the cubes and the cones", () => {
    const { cells, treeMeshes } = setupTrees();

    expect(treeMeshes).toHaveLength(2 * TREE_VARIANT_COUNT * TREE_STAGE_COUNT);
    for (const mesh of cells.pickables) {
      expect(cells.object.children).toContain(mesh);
    }
  });

  it("draws only the meshes that have something to show", () => {
    const game = setupTrees();
    const oak = tree(1, 1);
    expect(game.cells.pickables.every((mesh) => !mesh.visible)).toBe(true);

    game.cells.applyUpdate(full(1, oak, plant(2, 1)));

    const { foliage, trunk } = game.meshesAt(oak, TREE_STAGE_COUNT - 1);
    expect(game.cells.pickables.filter((mesh) => mesh.visible).sort()).toEqual(
      [game.plants, foliage, trunk].sort(),
    );

    game.cells.applyUpdate(delta(2, deadCellVisualState(1, 1)));
    expect(game.treeMeshes.every((mesh) => !mesh.visible)).toBe(true);
  });

  it("draws a plant of the tree family as a tree, not as a cube", () => {
    const game = setupTrees();
    const oak = tree(1, 1);

    game.cells.applyUpdate(full(1, oak, plant(2, 1)));

    expect(game.plants.count).toBe(1);
    expect(game.drawnPlants().has(indexOf(oak))).toBe(false);
    expect(game.treeCount()).toBe(1);
    expect(game.drawnTree(oak)).toBeDefined();
  });

  it("draws a tree at the stage of its growth", () => {
    const game = setupTrees();
    const trees = [0.1, 0.4, 0.7, 1].map((growthRatio, x) =>
      tree(x, 2, { growthRatio }),
    );

    game.cells.applyUpdate(full(1, ...trees));

    for (const cell of trees) {
      expect(game.drawnTree(cell)!.stage).toBe(treeStageOf(cell.growthRatio));
    }
    expect(game.drawnTree(trees[3]!)!.stage).toBe(TREE_STAGE_COUNT - 1);
    expect(game.treeCount()).toBe(trees.length);
  });

  it("stands a tree on the centre of its cell, turned and sized as its tile says", () => {
    const game = setupTrees();
    const sapling = tree(1, 1, { growthRatio: 0.25 });
    const adult = tree(4, 3, { essenceColor: BARK });

    game.cells.applyUpdate(full(1, sapling, adult));

    for (const cell of [sapling, adult]) {
      const drawn = game.drawnTree(cell)!;
      const { angle, stature } = treeTwistOf(indexOf(cell));
      const height = treeHeight(CELL_SIZE, cell.growthRatio, stature);
      expectVector(drawn.position, game.groundOf(cell));
      // Sa géométrie est haute de 1 : sa taille est sa hauteur, sans déformer.
      expectVector(drawn.scale, { x: height, y: height, z: height });
      const expected = new Quaternion().setFromAxisAngle(
        new Vector3(0, 1, 0),
        angle,
      );
      expect(Math.abs(drawn.turn.dot(expected))).toBeCloseTo(1, 5);
      // Le tronc est sous son feuillage : même place, même taille.
      expect(drawn.trunkMatrix.equals(drawn.foliageMatrix)).toBe(true);
    }
  });

  it("paints the foliage in the color of its family, shaded by its tufts", () => {
    const game = setupTrees();
    const oak = tree(1, 1, { essenceColor: MOSS, teamColor: BLUE });

    game.cells.applyUpdate(full(1, oak));

    expectColor(game.drawnTree(oak)!.color, MOSS);
    const { foliage, trunk } = game.meshesAt(oak, TREE_STAGE_COUNT - 1);
    expect((foliage.material as MeshStandardMaterial).vertexColors).toBe(true);
    expect((trunk.material as MeshStandardMaterial).vertexColors).toBe(false);
  });

  it("paints the trunk green for a sprout, and in its bark once grown", () => {
    const game = setupTrees();
    const sprout = tree(1, 1, { growthRatio: 0.05, essenceColor: MOSS });
    const young = tree(2, 1, { growthRatio: 0.3 });
    const adult = tree(3, 1, { teamColor: RED });
    game.cells.teamColors = true;

    game.cells.applyUpdate(full(1, sprout, young, adult));

    expectColor(game.drawnTree(sprout)!.trunkColor, TREE_SPROUT_COLOR);
    // Le bois ne prend jamais la couleur de l'équipe.
    expectColor(game.drawnTree(adult)!.trunkColor, TREE_TRUNK_COLOR);
    const between = new Color(TREE_SPROUT_COLOR).lerp(
      new Color(TREE_TRUNK_COLOR),
      treeBarkAge(0.3),
    );
    expectVector(
      channelsOf(game.drawnTree(young)!.trunkColor),
      channelsOf(between),
    );
    expect(treeBarkAge(0.3)).toBeGreaterThan(0);
    expect(treeBarkAge(0.3)).toBeLessThan(1);
  });

  it("paints the foliage in the color of its team when asked to", () => {
    const game = setupTrees();
    const oak = tree(1, 1, { essenceColor: MOSS, teamColor: BLUE });
    game.cells.teamColors = true;

    game.cells.applyUpdate(full(1, oak));

    expectColor(game.drawnTree(oak)!.color, BLUE);
  });

  it("puts the life bar of a tree above its top", () => {
    const game = setupTrees();
    const oak = tree(1, 1, { teamColor: BLUE, lifeRatio: 0.4 });

    game.cells.applyUpdate(full(1, oak));

    const [bar] = game.drawnBars();
    const { stature } = treeTwistOf(indexOf(oak));
    const height = treeHeight(CELL_SIZE, 1, stature);
    expect(bar!.anchor.y).toBeCloseTo(lifeBarAltitude(CELL_SIZE, 1, height), 5);
    expect(bar!.anchor.y).toBeGreaterThan(height);
    expectColor(bar!.tint, BLUE);
  });

  it("grows a tree between two cycles, from stage to stage, its bar rising with it", () => {
    const game = setupTrees();
    const at = { x: 1, y: 1 };
    const { stature } = treeTwistOf(indexOf(at));
    game.cells.applyUpdate(full(1));

    game.cells.applyUpdate(
      delta(
        2,
        tree(1, 1, {
          essenceColor: BARK,
          growthRatio: 0.5,
          nextGrowthRatio: 1,
        }),
      ),
    );
    const before = game.drawnTree(at)!;
    expect(before.stage).toBeLessThan(treeStageOf(0.5) + 1);

    // À mi-chemin : il a changé de stade, sans se dédoubler ni changer de teinte.
    game.cells.advance(0.5);
    const midway = game.drawnTree(at)!;
    expect(game.treeCount()).toBe(1);
    expect(midway.stage).toBeGreaterThan(before.stage);
    expect(midway.stage).toBeLessThan(TREE_STAGE_COUNT - 1);
    expect(midway.scale.y).toBeGreaterThan(before.scale.y);
    expectColor(midway.color, BARK);
    expect(midway.trunkMatrix.equals(midway.foliageMatrix)).toBe(true);

    game.cells.advance(0.5);
    const height = treeHeight(CELL_SIZE, 1, stature);
    const drawn = game.drawnTree(at)!;
    expect(game.treeCount()).toBe(1);
    expect(drawn.stage).toBe(TREE_STAGE_COUNT - 1);
    expectVector(drawn.scale, { x: height, y: height, z: height });
    expect(drawn.trunkMatrix.equals(drawn.foliageMatrix)).toBe(true);
    expectColor(drawn.color, BARK);
    expectColor(drawn.trunkColor, TREE_TRUNK_COLOR);
    expect(game.drawnBars()).toHaveLength(1);
    expect(game.drawnBars()[0]!.anchor.y).toBeCloseTo(
      lifeBarAltitude(CELL_SIZE, 1, height),
      5,
    );
  });

  it("keeps the other trees of a stage as they were when one grows out of it", () => {
    const game = setupTrees();
    const [first, second] = twoTilesOfOneVariant();
    const growing = tree(first.x, first.y, {
      essenceColor: MOSS,
      growthRatio: 0.5,
      nextGrowthRatio: 1,
    });
    const waiting = tree(second.x, second.y, {
      essenceColor: BARK,
      growthRatio: 0.5,
    });
    // Déjà là au premier affichage : aucun des deux ne sort de terre.
    game.cells.applyUpdate(full(1, growing, waiting));
    const before = game.drawnTree(waiting)!;
    expect(game.drawnTree(growing)!.stage).toBe(before.stage);

    game.cells.advance(1);

    expect(game.treeCount()).toBe(2);
    expect(game.drawnTree(growing)!.stage).toBe(TREE_STAGE_COUNT - 1);
    expectColor(game.drawnTree(growing)!.color, MOSS);
    const after = game.drawnTree(waiting)!;
    expect(after.stage).toBe(before.stage);
    expect(after.foliageMatrix.equals(before.foliageMatrix)).toBe(true);
    expect(after.trunkMatrix.equals(before.trunkMatrix)).toBe(true);
    expectColor(after.color, BARK);
    expect(channelsOf(after.trunkColor)).toEqual(channelsOf(before.trunkColor));
  });

  it("keeps the other tree of a variant as it was when one dies", () => {
    const game = setupTrees();
    const [first, second] = twoTilesOfOneVariant();
    const dying = tree(first.x, first.y, { essenceColor: MOSS });
    const staying = tree(second.x, second.y, { essenceColor: BARK });
    game.cells.applyUpdate(full(1, dying, staying));
    const before = game.drawnTree(staying)!;

    game.cells.applyUpdate(delta(2, deadCellVisualState(first.x, first.y)));

    expect(game.treeCount()).toBe(1);
    expect(game.drawnTree(dying)).toBeUndefined();
    const after = game.drawnTree(staying)!;
    expect(after.foliageMatrix.equals(before.foliageMatrix)).toBe(true);
    expect(after.trunkMatrix.equals(before.trunkMatrix)).toBe(true);
    expectColor(after.color, BARK);
    expectColor(after.trunkColor, TREE_TRUNK_COLOR);
    expect(game.drawnBars()).toHaveLength(1);
  });

  it("changes the shape of a tile with what lives on it", () => {
    const game = setupTrees();
    game.cells.applyUpdate(full(1, tree(1, 1)));

    game.cells.applyUpdate(delta(2, plant(1, 1)));
    expect(game.treeCount()).toBe(0);
    expect(game.plants.count).toBe(1);

    game.cells.applyUpdate(delta(3, tree(1, 1)));
    expect(game.treeCount()).toBe(1);
    expect(game.plants.count).toBe(0);

    game.cells.applyUpdate(delta(4, fixture(1, 1, "spawn")));
    expect(game.treeCount()).toBe(0);
    expect(game.fixtures.count).toBe(1);
    expect(game.drawnBars()).toEqual([]);

    game.cells.applyUpdate(delta(5, tree(1, 1)));
    game.cells.applyUpdate(delta(6, deadCellVisualState(1, 1)));
    expect(game.treeCount()).toBe(0);
    expect(game.fixtures.count).toBe(0);
  });

  it("forgets every tree on a full update", () => {
    const game = setupTrees();
    game.cells.applyUpdate(full(1, tree(1, 1), tree(2, 2), tree(3, 3)));

    game.cells.applyUpdate(full(2, tree(4, 4)));

    expect(game.treeCount()).toBe(1);
    expect(game.drawnTree({ x: 4, y: 4 })).toBeDefined();
  });

  it("names the tile of a tree touched by its foliage or by its trunk", () => {
    const game = setupTrees();
    const oak = tree(4, 2);
    game.cells.applyUpdate(full(1, oak));
    const { foliage, trunk } = game.meshesAt(oak, TREE_STAGE_COUNT - 1);

    expect(game.cells.cellIndexOf(foliage, 0)).toBe(indexOf(oak));
    expect(game.cells.cellIndexOf(trunk, 0)).toBe(indexOf(oak));
  });

  it("has room for a whole map of trees, at any one stage", () => {
    const game = setupTrees();
    const forestAt = (growthRatio: number) =>
      Array.from({ length: GRID.width * GRID.height }, (_, at) =>
        tree(at % GRID.width, Math.floor(at / GRID.width), { growthRatio }),
      );

    for (const [revision, growthRatio] of [0.3, 1].entries()) {
      const forest = forestAt(growthRatio);
      game.cells.applyUpdate(full(revision + 1, ...forest));

      expect(game.treeCount()).toBe(forest.length);
      for (const cell of forest) {
        expectVector(game.drawnTree(cell)!.position, game.groundOf(cell));
      }
    }
  });
});

describe("CellsRenderer mushrooms", () => {
  function mushroom(
    x: number,
    y: number,
    seed: PlantSeed = {},
  ): CellVisualState {
    return { ...plant(x, y, seed), familyId: "mushroom" };
  }

  function setupMushrooms() {
    const game = setup();
    const { cells } = game;
    const first = 2 + 2 * TREE_VARIANT_COUNT * TREE_STAGE_COUNT;
    const mushroomMeshes = cells.pickables.slice(
      first,
      first + 2 * MUSHROOM_VARIANT_COUNT * MUSHROOM_STAGE_COUNT,
    );
    /** Le chapeau et le corps des champignons de cette case, à ce stade. */
    const meshesAt = (cell: { x: number; y: number }, stage: number) => {
      const at =
        2 * (mushroomVariantOf(indexOf(cell)) * MUSHROOM_STAGE_COUNT + stage);
      return { cap: mushroomMeshes[at]!, body: mushroomMeshes[at + 1]! };
    };
    return {
      ...game,
      mushroomMeshes,
      meshesAt,
      mushroomCount: () =>
        mushroomMeshes.reduce((total, mesh) => total + mesh.count, 0) / 2,
      /** Le champignon dessiné sur cette case : son stade, ses couleurs. */
      drawnMushroom(cell: { x: number; y: number }) {
        for (let stage = 0; stage < MUSHROOM_STAGE_COUNT; stage++) {
          const { cap, body } = meshesAt(cell, stage);
          for (let slot = 0; slot < cap.count; slot++) {
            if (cells.cellIndexOf(cap, slot) !== indexOf(cell)) continue;
            const capMatrix = new Matrix4();
            const bodyMatrix = new Matrix4();
            cap.getMatrixAt(slot, capMatrix);
            body.getMatrixAt(slot, bodyMatrix);
            const color = new Color();
            const bodyColor = new Color();
            cap.getColorAt(slot, color);
            body.getColorAt(slot, bodyColor);
            const position = new Vector3();
            const scale = new Vector3();
            capMatrix.decompose(position, new Quaternion(), scale);
            return {
              stage,
              capMatrix,
              bodyMatrix,
              position,
              scale,
              color,
              bodyColor,
            };
          }
        }
        return undefined;
      },
    };
  }

  /** La couleur d'un chapeau de cette teinte, à cette pousse. */
  function capColor(tint: number, growthRatio: number): Color {
    return new Color(tint).lerp(
      new Color(0xffffff),
      MUSHROOM_YOUNG_CAP_PALENESS * (1 - mushroomCapAge(growthRatio)),
    );
  }

  it("has two meshes per mushroom variant and stage, after the trees", () => {
    const { cells, mushroomMeshes } = setupMushrooms();

    expect(mushroomMeshes).toHaveLength(
      2 * MUSHROOM_VARIANT_COUNT * MUSHROOM_STAGE_COUNT,
    );
    for (const mesh of mushroomMeshes) {
      expect(cells.object.children).toContain(mesh);
      expect(mesh.visible).toBe(false);
    }
  });

  it("draws a plant of the mushroom family as a mushroom, at the stage of its growth", () => {
    const game = setupMushrooms();
    const mushrooms = [0.25, 0.5, 0.75, 1].map((growthRatio, x) =>
      mushroom(x, 2, { growthRatio }),
    );

    game.cells.applyUpdate(full(1, ...mushrooms, plant(5, 2)));

    expect(game.plants.count).toBe(1);
    expect(game.mushroomCount()).toBe(mushrooms.length);
    for (const cell of mushrooms) {
      expect(game.drawnPlants().has(indexOf(cell))).toBe(false);
      expect(game.drawnMushroom(cell)!.stage).toBe(
        mushroomStageOf(cell.growthRatio),
      );
    }
  });

  it("stands a mushroom on the centre of its cell, sized as its tile says", () => {
    const game = setupMushrooms();
    const button = mushroom(1, 1, { growthRatio: 0.25 });
    const open = mushroom(4, 3);

    game.cells.applyUpdate(full(1, button, open));

    for (const cell of [button, open]) {
      const drawn = game.drawnMushroom(cell)!;
      const { stature } = plantTwistOf(indexOf(cell));
      const height = mushroomHeight(CELL_SIZE, cell.growthRatio, stature);
      expectVector(drawn.position, game.groundOf(cell));
      expectVector(drawn.scale, { x: height, y: height, z: height });
      expect(drawn.bodyMatrix.equals(drawn.capMatrix)).toBe(true);
    }
  });

  it("paints the cap in the color of its family, pale until it opens, and leaves the rest its own colors", () => {
    const game = setupMushrooms();
    const button = mushroom(1, 1, { growthRatio: 0.25, essenceColor: RED });
    const open = mushroom(2, 1, { essenceColor: RED, teamColor: BLUE });

    game.cells.applyUpdate(full(1, button, open));

    expectColor(game.drawnMushroom(open)!.color, RED);
    expectVector(
      channelsOf(game.drawnMushroom(button)!.color),
      channelsOf(capColor(RED, 0.25)),
    );
    expect(mushroomCapAge(0.25)).toBeLessThan(1);
    for (const cell of [button, open]) {
      expectColor(game.drawnMushroom(cell)!.bodyColor, 0xffffff);
    }
    const { cap, body } = game.meshesAt(open, MUSHROOM_STAGE_COUNT - 1);
    expect((cap.material as MeshStandardMaterial).vertexColors).toBe(false);
    expect((body.material as MeshStandardMaterial).vertexColors).toBe(true);
  });

  it("paints the cap in the color of its team when asked to", () => {
    const game = setupMushrooms();
    const open = mushroom(1, 1, { essenceColor: RED, teamColor: BLUE });
    game.cells.teamColors = true;

    game.cells.applyUpdate(full(1, open));

    expectColor(game.drawnMushroom(open)!.color, BLUE);
    expectColor(game.drawnMushroom(open)!.bodyColor, 0xffffff);
  });

  it("puts the life bar of a mushroom above its top", () => {
    const game = setupMushrooms();
    const open = mushroom(1, 1, { teamColor: BLUE });

    game.cells.applyUpdate(full(1, open));

    const { stature } = plantTwistOf(indexOf(open));
    const height = mushroomHeight(CELL_SIZE, 1, stature);
    expect(game.drawnBars()[0]!.anchor.y).toBeCloseTo(
      lifeBarAltitude(CELL_SIZE, 1, height),
      5,
    );
  });

  it("grows a mushroom from stage to stage, its cap taking its color", () => {
    const game = setupMushrooms();
    const at = { x: 1, y: 1 };
    const { stature } = plantTwistOf(indexOf(at));
    game.cells.applyUpdate(
      full(
        1,
        mushroom(1, 1, {
          essenceColor: RED,
          growthRatio: 0.25,
          nextGrowthRatio: 1,
        }),
      ),
    );
    const before = game.drawnMushroom(at)!;

    game.cells.advance(0.5);
    const midway = game.drawnMushroom(at)!;
    expect(game.mushroomCount()).toBe(1);
    expect(midway.stage).toBeGreaterThan(before.stage);
    expect(midway.stage).toBeLessThan(MUSHROOM_STAGE_COUNT - 1);
    expect(midway.scale.y).toBeGreaterThan(before.scale.y);
    expectVector(channelsOf(midway.color), channelsOf(capColor(RED, 0.625)));

    game.cells.advance(0.5);
    const height = mushroomHeight(CELL_SIZE, 1, stature);
    const drawn = game.drawnMushroom(at)!;
    expect(game.mushroomCount()).toBe(1);
    expect(drawn.stage).toBe(MUSHROOM_STAGE_COUNT - 1);
    expectVector(drawn.scale, { x: height, y: height, z: height });
    expect(drawn.bodyMatrix.equals(drawn.capMatrix)).toBe(true);
    expectColor(drawn.color, RED);
    expectColor(drawn.bodyColor, 0xffffff);
    expect(game.drawnBars()[0]!.anchor.y).toBeCloseTo(
      lifeBarAltitude(CELL_SIZE, 1, height),
      5,
    );
  });

  it("changes the shape of a tile between mushroom, tree, cube and nothing", () => {
    const game = setupMushrooms();
    const treeMeshes = game.cells.pickables.slice(
      2,
      2 + 2 * TREE_VARIANT_COUNT * TREE_STAGE_COUNT,
    );
    const treeCount = () =>
      treeMeshes.reduce((total, mesh) => total + mesh.count, 0) / 2;
    game.cells.applyUpdate(full(1, mushroom(1, 1)));
    expect(game.mushroomCount()).toBe(1);

    game.cells.applyUpdate(
      delta(2, { ...plant(1, 1), familyId: "tree" } as CellVisualState),
    );
    expect(game.mushroomCount()).toBe(0);
    expect(treeCount()).toBe(1);

    game.cells.applyUpdate(delta(3, mushroom(1, 1)));
    expect(game.mushroomCount()).toBe(1);
    expect(treeCount()).toBe(0);

    game.cells.applyUpdate(delta(4, plant(1, 1)));
    expect(game.mushroomCount()).toBe(0);
    expect(game.plants.count).toBe(1);

    game.cells.applyUpdate(delta(5, mushroom(1, 1)));
    game.cells.applyUpdate(delta(6, deadCellVisualState(1, 1)));
    expect(game.mushroomCount()).toBe(0);
    expect(game.plants.count).toBe(0);
    expect(game.drawnBars()).toEqual([]);
  });

  it("has room for a whole map of mushrooms", () => {
    const game = setupMushrooms();
    const field = Array.from({ length: GRID.width * GRID.height }, (_, at) =>
      mushroom(at % GRID.width, Math.floor(at / GRID.width)),
    );

    game.cells.applyUpdate(full(1, ...field));

    expect(game.mushroomCount()).toBe(field.length);
    for (const cell of field) {
      expectVector(game.drawnMushroom(cell)!.position, game.groundOf(cell));
    }
  });
});

describe("CellsRenderer flowers", () => {
  function flower(x: number, y: number, seed: PlantSeed = {}): CellVisualState {
    return { ...plant(x, y, seed), familyId: "flora" };
  }

  function setupFlowers() {
    const game = setup();
    const { cells } = game;
    const first =
      2 +
      2 * TREE_VARIANT_COUNT * TREE_STAGE_COUNT +
      2 * MUSHROOM_VARIANT_COUNT * MUSHROOM_STAGE_COUNT;
    const flowerMeshes = cells.pickables.slice(first);
    /** Les pétales et le corps des fleurs de cette case, à ce stade. */
    const meshesAt = (cell: { x: number; y: number }, stage: number) => {
      const at =
        2 * (flowerVariantOf(indexOf(cell)) * FLOWER_STAGE_COUNT + stage);
      return { petals: flowerMeshes[at]!, body: flowerMeshes[at + 1]! };
    };
    return {
      ...game,
      flowerMeshes,
      meshesAt,
      flowerCount: () =>
        flowerMeshes.reduce((total, mesh) => total + mesh.count, 0) / 2,
      /** La fleur dessinée sur cette case : son stade, ses couleurs. */
      drawnFlower(cell: { x: number; y: number }) {
        for (let stage = 0; stage < FLOWER_STAGE_COUNT; stage++) {
          const { petals, body } = meshesAt(cell, stage);
          for (let slot = 0; slot < petals.count; slot++) {
            if (cells.cellIndexOf(petals, slot) !== indexOf(cell)) continue;
            const petalsMatrix = new Matrix4();
            const bodyMatrix = new Matrix4();
            petals.getMatrixAt(slot, petalsMatrix);
            body.getMatrixAt(slot, bodyMatrix);
            const color = new Color();
            const bodyColor = new Color();
            petals.getColorAt(slot, color);
            body.getColorAt(slot, bodyColor);
            const position = new Vector3();
            const scale = new Vector3();
            petalsMatrix.decompose(position, new Quaternion(), scale);
            return {
              stage,
              petalsMatrix,
              bodyMatrix,
              position,
              scale,
              color,
              bodyColor,
            };
          }
        }
        return undefined;
      },
    };
  }

  /** La couleur des pétales d'une fleur de cette teinte, à cette pousse. */
  function petalColor(tint: number, growthRatio: number): Color {
    return new Color(tint).lerp(
      new Color(FLOWER_BUD_COLOR),
      FLOWER_YOUNG_PETAL_PALENESS * (1 - flowerPetalAge(growthRatio)),
    );
  }

  it("has two meshes per flower variant and stage, after the mushrooms, seen from both sides", () => {
    const { cells, flowerMeshes } = setupFlowers();

    expect(flowerMeshes).toHaveLength(
      2 * FLOWER_VARIANT_COUNT * FLOWER_STAGE_COUNT,
    );
    for (const mesh of flowerMeshes) {
      expect(cells.object.children).toContain(mesh);
      expect(mesh.visible).toBe(false);
      const material = mesh.material as MeshStandardMaterial;
      expect(material.side).toBe(DoubleSide);
      expect(material.vertexColors).toBe(true);
    }
    // Les autres formes sont pleines : un seul côté suffit.
    for (const mesh of cells.pickables.slice(0, -flowerMeshes.length)) {
      expect((mesh.material as MeshStandardMaterial).side).toBe(FrontSide);
    }
  });

  it("draws a plant of the flora family as a flower, at the stage of its growth", () => {
    const game = setupFlowers();
    const flowers = [0.25, 0.5, 0.75, 1].map((growthRatio, x) =>
      flower(x, 2, { growthRatio }),
    );

    game.cells.applyUpdate(full(1, ...flowers, plant(5, 2)));

    expect(game.plants.count).toBe(1);
    expect(game.flowerCount()).toBe(flowers.length);
    for (const cell of flowers) {
      expect(game.drawnPlants().has(indexOf(cell))).toBe(false);
      expect(game.drawnFlower(cell)!.stage).toBe(
        flowerStageOf(cell.growthRatio),
      );
    }
  });

  it("stands a flower on the centre of its cell, sized as its tile says", () => {
    const game = setupFlowers();
    const bud = flower(1, 1, { growthRatio: 0.25 });
    const open = flower(4, 3);

    game.cells.applyUpdate(full(1, bud, open));

    for (const cell of [bud, open]) {
      const drawn = game.drawnFlower(cell)!;
      const { stature } = plantTwistOf(indexOf(cell));
      const height = flowerHeight(CELL_SIZE, cell.growthRatio, stature);
      expectVector(drawn.position, game.groundOf(cell));
      expectVector(drawn.scale, { x: height, y: height, z: height });
      expect(drawn.bodyMatrix.equals(drawn.petalsMatrix)).toBe(true);
    }
  });

  it("paints the petals in the color of its family, pale while it is a bud, and leaves the rest its own colors", () => {
    const game = setupFlowers();
    const bud = flower(1, 1, { growthRatio: 0.25, essenceColor: RED });
    const open = flower(2, 1, { essenceColor: RED, teamColor: BLUE });

    game.cells.applyUpdate(full(1, bud, open));

    expectColor(game.drawnFlower(open)!.color, RED);
    expectVector(
      channelsOf(game.drawnFlower(bud)!.color),
      channelsOf(petalColor(RED, 0.25)),
    );
    expect(flowerPetalAge(0.25)).toBeLessThan(1);
    for (const cell of [bud, open]) {
      expectColor(game.drawnFlower(cell)!.bodyColor, 0xffffff);
    }
  });

  it("paints the petals in the color of its team when asked to", () => {
    const game = setupFlowers();
    const open = flower(1, 1, { essenceColor: RED, teamColor: BLUE });
    game.cells.teamColors = true;

    game.cells.applyUpdate(full(1, open));

    expectColor(game.drawnFlower(open)!.color, BLUE);
    expectColor(game.drawnFlower(open)!.bodyColor, 0xffffff);
  });

  it("puts the life bar of a flower above its top", () => {
    const game = setupFlowers();
    const open = flower(1, 1, { teamColor: BLUE });

    game.cells.applyUpdate(full(1, open));

    const { stature } = plantTwistOf(indexOf(open));
    const height = flowerHeight(CELL_SIZE, 1, stature);
    expect(game.drawnBars()[0]!.anchor.y).toBeCloseTo(
      lifeBarAltitude(CELL_SIZE, 1, height),
      5,
    );
  });

  it("grows a flower from stage to stage, its petals taking their color", () => {
    const game = setupFlowers();
    const at = { x: 1, y: 1 };
    const { stature } = plantTwistOf(indexOf(at));
    game.cells.applyUpdate(
      full(
        1,
        flower(1, 1, {
          essenceColor: RED,
          growthRatio: 0.25,
          nextGrowthRatio: 1,
        }),
      ),
    );
    const before = game.drawnFlower(at)!;

    game.cells.advance(0.5);
    const midway = game.drawnFlower(at)!;
    expect(game.flowerCount()).toBe(1);
    expect(midway.stage).toBeGreaterThan(before.stage);
    expect(midway.stage).toBeLessThan(FLOWER_STAGE_COUNT - 1);
    expect(midway.scale.y).toBeGreaterThan(before.scale.y);
    expectVector(channelsOf(midway.color), channelsOf(petalColor(RED, 0.625)));

    game.cells.advance(0.5);
    const height = flowerHeight(CELL_SIZE, 1, stature);
    const drawn = game.drawnFlower(at)!;
    expect(game.flowerCount()).toBe(1);
    expect(drawn.stage).toBe(FLOWER_STAGE_COUNT - 1);
    expectVector(drawn.scale, { x: height, y: height, z: height });
    expect(drawn.bodyMatrix.equals(drawn.petalsMatrix)).toBe(true);
    expectColor(drawn.color, RED);
    expectColor(drawn.bodyColor, 0xffffff);
  });

  it("changes the shape of a tile between flower, cube and nothing", () => {
    const game = setupFlowers();
    game.cells.applyUpdate(full(1, flower(1, 1)));
    expect(game.flowerCount()).toBe(1);

    game.cells.applyUpdate(delta(2, plant(1, 1)));
    expect(game.flowerCount()).toBe(0);
    expect(game.plants.count).toBe(1);

    game.cells.applyUpdate(delta(3, flower(1, 1)));
    expect(game.flowerCount()).toBe(1);
    expect(game.plants.count).toBe(0);

    game.cells.applyUpdate(delta(4, deadCellVisualState(1, 1)));
    expect(game.flowerCount()).toBe(0);
    expect(game.drawnBars()).toEqual([]);
  });

  it("has room for a whole map of flowers", () => {
    const game = setupFlowers();
    const field = Array.from({ length: GRID.width * GRID.height }, (_, at) =>
      flower(at % GRID.width, Math.floor(at / GRID.width)),
    );

    game.cells.applyUpdate(full(1, ...field));

    expect(game.flowerCount()).toBe(field.length);
    for (const cell of field) {
      expectVector(game.drawnFlower(cell)!.position, game.groundOf(cell));
    }
  });
});
