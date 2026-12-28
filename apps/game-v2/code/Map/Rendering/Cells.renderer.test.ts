import {
  Color,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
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
import { fixtureShape, lifeBarAltitude, plantSide } from "./CellShape";
import { CellsRenderer } from "./Cells.renderer";
import { LIFE_BAR_NEUTRAL_COLOR, NEUTRAL_FIXTURE_COLOR } from "./MapPalette";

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
