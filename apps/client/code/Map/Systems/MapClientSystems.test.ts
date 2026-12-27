import { seedRangeBehavior } from "@/shared/content/cards/SeedRange";
import type { GridKind } from "@/shared/content/map/grid";
import { describe, expect, it } from "vitest";
import { cellRecord, type CellSeed } from "../Testing/cellRecord";
import {
  InnateModifierSourceResource,
  installAttributeState,
} from "../../Attributes/main";
import {
  CellCommandGatewayResource,
  CellSpatialResource,
} from "../../Core/Contracts/Cell.contract";
import {
  createDevSettings,
  DevSettingsResource,
} from "../../Core/Contracts/DevSettings.contract";
import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import { SimulationStepResource } from "../../Core/Contracts/Simulation.contract";
import { Scheduler } from "../../Core/ECS/Scheduler";
import { World } from "../../Core/ECS/World";
import { contentMessage } from "../../Core/I18n/Message";
import { Controls } from "../../Core/Resources/Controls.resource";
import {
  ControlsResource,
  createInputState,
  InputStateResource,
  ScreenSizeResource,
} from "../../Core/Runtime/ClientResources";
import { DeltaTimeResource } from "../../Core/Runtime/RuntimeResources";
import {
  DEFAULT_GAME_CONTROLS,
  GAME_COMMANDS,
} from "../../Core/Types/Controls.type";
import {
  BehaviorCatalogResource,
  createBehaviorCatalog,
  createEssenceCatalog,
  EssenceCatalogResource,
  PLANTS_INNATE_MODIFIER_SOURCE,
  toBehaviorInstance,
} from "../../Plants/main";
import { HoveredGridCellResource } from "../Resources/HoveredGridCell.resource";
import { MapCameraResource } from "../Resources/MapCamera.resource";
import { MapDebugOverlaysResource } from "../Resources/MapDebugOverlays.resource";
import { MapUiEvents } from "../Resources/MapEvents.resource";
import { MapPickingResource } from "../Resources/MapPicking.resource";
import { MapViewportResource } from "../Resources/MapViewport.resource";
import { SeedRangeExtractionResource } from "../Resources/SeedRangeExtraction.resource";
import { TileInfoExtractionResource } from "../Resources/TileInfoExtraction.resource";
import { installMapResources } from "../Resources/installMapResources";
import { unpackIndex } from "../Types/Grid.type";
import {
  CAMERA_MAX_ZOOM,
  CAMERA_MIN_ZOOM,
  CAMERA_PAN_SPEED,
  CAMERA_ZOOM_RATE,
} from "../Types/Map.type";
import { CameraInputSystem } from "./CameraInput.system";
import { DebugOverlayExtractionSystem } from "./DebugOverlayExtraction.system";
import { GridLayoutSystem } from "./GridLayout.system";
import { HoverInputSystem } from "./HoverInput.system";
import { collectSeedRangeCoverage } from "../Utilities/SeedRange";
import { SeedRangeExtractionSystem } from "./SeedRangeExtraction.system";
import { TileInfoExtractionSystem } from "./TileInfoExtraction.system";
import { WaypointInputSystem } from "./WaypointInput.system";

const WIDTH = 20;
const HEIGHT = 10;
const CELL_SIZE = 16;
const SCREEN = { width: 400, height: 300 };
const SEED_RANGE = seedRangeBehavior(1);

const CELL: CellSeed = {
  x: 2,
  y: 3,
  essenceId: "flora",
  life: 80,
  maximumLife: 100,
  reproductionPoints: 7,
  playerId: "player:1",
  teamId: "team:blue",
};

/** Touche physique liée à une commande clavier, lue dans la config. */
function keyOf(command: keyof typeof DEFAULT_GAME_CONTROLS): string {
  const binding = DEFAULT_GAME_CONTROLS[command];
  if (binding.kind !== "keyboard") throw new Error(`${command} has no key`);
  return binding.code;
}

function setup(kind?: GridKind) {
  const world = new World();
  installAttributeState(world);
  installMapResources(world, WIDTH, HEIGHT, CELL_SIZE, kind);
  const behaviors = createBehaviorCatalog([SEED_RANGE]);
  world.resources.add(BehaviorCatalogResource, behaviors);
  world.resources.add(EssenceCatalogResource, createEssenceCatalog(behaviors));
  world.resources.add(
    InnateModifierSourceResource,
    PLANTS_INNATE_MODIFIER_SOURCE,
  );
  const input = createInputState();
  world.resources.add(InputStateResource, input);
  world.resources.add(ControlsResource, new Controls());
  world.resources.add(DeltaTimeResource, { milliseconds: 1000 });
  world.resources.add(ScreenSizeResource, { ...SCREEN, revision: 0 });
  const settings = createDevSettings();
  world.resources.add(DevSettingsResource, settings);
  const scheduler = new Scheduler()
    .addSystem(new CameraInputSystem())
    .addSystem(new GridLayoutSystem())
    .addSystem(new HoverInputSystem())
    .addSystem(new WaypointInputSystem())
    .addSystem(new TileInfoExtractionSystem())
    .addSystem(new SeedRangeExtractionSystem())
    .addSystem(new DebugOverlayExtractionSystem());
  return {
    world,
    input,
    settings,
    camera: world.resources.get(MapCameraResource),
    viewport: world.resources.get(MapViewportResource),
    hovered: world.resources.get(HoveredGridCellResource),
    tileInfo: world.resources.get(TileInfoExtractionResource),
    seedRange: world.resources.get(SeedRangeExtractionResource),
    overlays: world.resources.get(MapDebugOverlaysResource),
    run: () => scheduler.run(world),
    spawn(cell: CellSeed): void {
      const commands = world.commands();
      world.resources
        .get(CellCommandGatewayResource)
        .restore(world, commands, cellRecord(cell));
      commands.flush();
    },
    selectTeam(teamId: string, playerId = CELL.playerId): void {
      const entity = world.createEntity();
      world.addComponent(entity, PlayerIdentityComponentType, {
        playerId,
        label: playerId,
      });
      world.addComponent(entity, TeamMembershipComponentType, { teamId });
      world.resources.add(SelectedPlayerResource, { entity });
    },
    /** Clic du bouton de waypoint sur ce point de l'écran, hors interface. */
    waypointClick(point: { x: number; y: number }): void {
      input.pointerPresses.push({
        button: DEFAULT_GAME_CONTROLS[GAME_COMMANDS.placeWaypoint].button,
        x: point.x,
        y: point.y,
        overUi: false,
      });
    },
    /** Centre écran de la case donnée, d'après le repère courant. */
    screenOf(x: number, y: number) {
      const viewport = world.resources.get(MapViewportResource);
      const center = viewport.display.cellCenter(x, y);
      return {
        x: viewport.originX + center.x * viewport.scale,
        y: viewport.originY + center.y * viewport.scale,
        overUi: false,
      };
    },
  };
}

describe("map.camera-input", () => {
  it("leaves the camera alone while no command is held", () => {
    const game = setup();
    const before = { ...game.camera };

    game.run();

    expect(game.camera).toEqual(before);
  });

  it("pans at a constant screen speed, whatever the zoom", () => {
    const game = setup();
    const seconds = 0.1;
    game.world.resources.get(DeltaTimeResource).milliseconds = seconds * 1000;
    game.input.keysHeld.add(keyOf(GAME_COMMANDS.panCameraRight));
    game.camera.centerX = 0;

    game.run();
    const atZoomOne = game.camera.centerX;
    game.camera.centerX = 0;
    game.camera.zoom = 2;
    game.run();

    expect(atZoomOne).toBeCloseTo((CAMERA_PAN_SPEED * seconds) / CELL_SIZE);
    expect(game.camera.centerX).toBeCloseTo(atZoomOne / 2);
  });

  it("keeps the aimed point on the map", () => {
    const game = setup();
    game.world.resources.get(DeltaTimeResource).milliseconds = 60_000;
    game.input.keysHeld.add(keyOf(GAME_COMMANDS.panCameraLeft));
    game.input.keysHeld.add(keyOf(GAME_COMMANDS.panCameraUp));
    game.run();
    expect(game.camera).toMatchObject({ centerX: 0, centerY: 0 });

    game.input.keysHeld.clear();
    game.input.keysHeld.add(keyOf(GAME_COMMANDS.panCameraRight));
    game.input.keysHeld.add(keyOf(GAME_COMMANDS.panCameraDown));
    game.run();
    expect(game.camera).toMatchObject({ centerX: WIDTH, centerY: HEIGHT });
  });

  it("zooms by a fixed rate per second, between its bounds", () => {
    const game = setup();
    const shift = ["ShiftLeft", keyOf(GAME_COMMANDS.zoomCameraIn)];
    for (const code of shift) game.input.keysHeld.add(code);

    game.run();
    expect(game.camera.zoom).toBeCloseTo(CAMERA_ZOOM_RATE);

    for (let i = 0; i < 10; i++) game.run();
    expect(game.camera.zoom).toBe(CAMERA_MAX_ZOOM);

    game.input.keysHeld.clear();
    game.input.keysHeld.add("ShiftLeft");
    game.input.keysHeld.add(keyOf(GAME_COMMANDS.zoomCameraOut));
    for (let i = 0; i < 10; i++) game.run();
    expect(game.camera.zoom).toBe(CAMERA_MIN_ZOOM);
  });
});

describe("map.grid-layout", () => {
  it("puts the aimed point at the centre of the screen", () => {
    const game = setup();

    game.run();

    expect(game.viewport).toMatchObject({
      scale: 1,
      originX: SCREEN.width / 2 - (WIDTH / 2) * CELL_SIZE,
      originY: SCREEN.height / 2 - (HEIGHT / 2) * CELL_SIZE,
    });
  });

  it("follows the zoom and lands on whole pixels", () => {
    const game = setup();
    game.camera.zoom = 1.5;
    game.camera.centerX = 3.33;
    game.camera.centerY = 1.11;

    game.run();

    expect(game.viewport.scale).toBe(1.5);
    expect(game.viewport.originX).toBe(
      Math.round(SCREEN.width / 2 - 3.33 * CELL_SIZE * 1.5),
    );
    expect(Number.isInteger(game.viewport.originX)).toBe(true);
    expect(Number.isInteger(game.viewport.originY)).toBe(true);
  });

  it("recentres when the screen is resized", () => {
    const game = setup();
    game.run();
    const before = game.viewport.originX;

    game.world.resources.get(ScreenSizeResource).width = SCREEN.width + 100;
    game.run();

    expect(game.viewport.originX).toBe(before + 50);
  });
});

describe("map.hover-input", () => {
  it("resolves the hovered cell with the viewport of the same frame", () => {
    const game = setup();
    game.run();
    game.input.pointer = game.screenOf(4, 6);
    // La caméra bouge dans cette frame : le survol suit le nouveau repère.
    game.input.keysHeld.add(keyOf(GAME_COMMANDS.panCameraRight));
    game.world.resources.get(DeltaTimeResource).milliseconds = 16;

    game.run();

    const shift = (CAMERA_PAN_SPEED * 0.016) / CELL_SIZE;
    expect(game.hovered.position).toEqual({
      x: Math.floor(4.5 + shift),
      y: 6,
    });
  });

  it("hovers nothing over a panel, off the map or without a pointer", () => {
    const game = setup();
    game.run();
    game.input.pointer = game.screenOf(1, 1);
    game.run();
    expect(game.hovered.position).toEqual({ x: 1, y: 1 });

    game.input.pointer = { ...game.screenOf(1, 1), overUi: true };
    game.run();
    expect(game.hovered.position).toBeNull();

    game.input.pointer = game.screenOf(WIDTH, 1);
    game.run();
    expect(game.hovered.position).toBeNull();

    game.input.pointer = null;
    game.run();
    expect(game.hovered.position).toBeNull();
  });

  it("hovers the cell the picking of the map finds, however the map is projected", () => {
    const game = setup();
    game.run();
    const asked: Array<{ x: number; y: number }> = [];
    game.world.resources.set(MapPickingResource, {
      cellAt: (x, y) => {
        asked.push({ x, y });
        return { x: 7, y: 2 };
      },
    });
    const pointer = game.screenOf(1, 1);

    game.input.pointer = pointer;
    game.run();

    // La visée reçoit le pointeur, et c'est sa case qui est survolée.
    expect(asked).toEqual([{ x: pointer.x, y: pointer.y }]);
    expect(game.hovered.position).toEqual({ x: 7, y: 2 });

    game.world.resources.set(MapPickingResource, { cellAt: () => null });
    game.run();
    expect(game.hovered.position).toBeNull();
  });

  it("keeps the same position object while the cell does not change", () => {
    const game = setup();
    game.run();
    game.input.pointer = game.screenOf(1, 1);
    game.run();
    const first = game.hovered.position;

    game.input.pointer = {
      ...game.screenOf(1, 1),
      x: game.screenOf(1, 1).x + 1,
    };
    game.run();

    expect(game.hovered.position).toBe(first);
  });
});

describe("map.waypoint-input", () => {
  it("asks for the waypoint on the clicked cell of a flat map", () => {
    const game = setup();
    game.selectTeam(CELL.teamId);
    game.run();

    game.waypointClick(game.screenOf(4, 6));
    game.run();

    expect(MapUiEvents.of(game.world).read("map:set-waypoint")).toEqual([
      { playerId: CELL.playerId, position: { x: 4, y: 6 } },
    ]);
  });

  it("asks for the waypoint on the cell the picking of the map finds, however the map is projected", () => {
    const game = setup();
    game.selectTeam(CELL.teamId);
    game.run();
    const asked: Array<{ x: number; y: number }> = [];
    game.world.resources.set(MapPickingResource, {
      cellAt: (x, y) => {
        asked.push({ x, y });
        return { x: 7, y: 2 };
      },
    });
    const click = game.screenOf(4, 6);

    game.waypointClick(click);
    game.run();

    // La visée reçoit le point du clic, et c'est sa case qui est demandée.
    expect(asked).toEqual([{ x: click.x, y: click.y }]);
    expect(MapUiEvents.of(game.world).read("map:set-waypoint")).toEqual([
      { playerId: CELL.playerId, position: { x: 7, y: 2 } },
    ]);
  });

  it("asks for nothing where the picking of the map finds no cell", () => {
    const game = setup();
    game.selectTeam(CELL.teamId);
    game.run();
    game.world.resources.set(MapPickingResource, { cellAt: () => null });

    game.waypointClick(game.screenOf(4, 6));
    game.run();

    expect(MapUiEvents.of(game.world).read("map:set-waypoint")).toEqual([]);
  });
});

describe("map client systems, on a map of hexagonal cells", () => {
  it("starts with the camera on the centre of the map", () => {
    const game = setup("hex");
    const { display } = game.viewport;
    const extent = display.mapSize({ width: WIDTH, height: HEIGHT });

    game.run();

    // Le milieu de la carte tombe au milieu de l'écran, au pixel près.
    expect(game.viewport.originX + extent.width / 2).toBeCloseTo(
      SCREEN.width / 2,
      0,
    );
    expect(game.viewport.originY + extent.height / 2).toBeCloseTo(
      SCREEN.height / 2,
      0,
    );
  });

  it("pans at the same screen speed along the columns and along the rows", () => {
    const game = setup("hex");
    const seconds = 0.1;
    const { pitch } = game.viewport.display;
    game.world.resources.get(DeltaTimeResource).milliseconds = seconds * 1000;
    game.input.keysHeld.add(keyOf(GAME_COMMANDS.panCameraRight));
    game.input.keysHeld.add(keyOf(GAME_COMMANDS.panCameraDown));
    game.camera.centerX = 0;
    game.camera.centerY = 0;

    game.run();

    // Les lignes sont plus serrées que les colonnes : il en défile plus.
    expect(pitch.y).toBeLessThan(pitch.x);
    expect(game.camera.centerX * pitch.x).toBeCloseTo(
      CAMERA_PAN_SPEED * seconds,
    );
    expect(game.camera.centerY * pitch.y).toBeCloseTo(
      CAMERA_PAN_SPEED * seconds,
    );
  });

  it("keeps the aimed point on the map, up to its far edges", () => {
    const game = setup("hex");
    const { display } = game.viewport;
    const extent = display.mapSize({ width: WIDTH, height: HEIGHT });
    game.world.resources.get(DeltaTimeResource).milliseconds = 60_000;
    game.input.keysHeld.add(keyOf(GAME_COMMANDS.panCameraRight));
    game.input.keysHeld.add(keyOf(GAME_COMMANDS.panCameraDown));

    game.run();

    expect(game.camera.centerX * display.pitch.x).toBeCloseTo(extent.width);
    expect(game.camera.centerY * display.pitch.y).toBeCloseTo(extent.height);
    // La carte déborde d'une demi-case : les lignes impaires sont décalées.
    expect(game.camera.centerX).toBeCloseTo(WIDTH + 0.5);
  });

  it("hovers the hexagon under the pointer, on even and odd rows, at any zoom", () => {
    const game = setup("hex");
    game.camera.zoom = 1.5;
    game.run();

    for (const [x, y] of [
      [0, 0],
      [4, 6],
      [4, 7],
      [WIDTH - 1, HEIGHT - 1],
    ] as const) {
      game.input.pointer = game.screenOf(x, y);
      game.run();
      expect(game.hovered.position).toEqual({ x, y });
    }

    game.input.pointer = game.screenOf(WIDTH, 2);
    game.run();
    expect(game.hovered.position).toBeNull();
  });

  it("covers the six neighbours of a seeding cell, not the corners of a square", () => {
    const game = setup("hex");
    game.spawn({ ...CELL, behaviors: [toBehaviorInstance(SEED_RANGE)] });
    game.selectTeam(CELL.teamId);

    game.run();

    const covered = game.seedRange.snapshot.freeCells
      .map(({ x, y }) => `${x},${y}`)
      .sort();
    // (2, 3) est sur une ligne impaire : ses voisines du dessus et du
    // dessous sont dans sa colonne et la suivante.
    expect(covered).toEqual(["1,3", "2,2", "2,4", "3,2", "3,3", "3,4"]);
  });
});

describe("map.tile-info-extraction", () => {
  it("publishes nothing while no cell is hovered", () => {
    const game = setup();

    game.run();

    expect(game.tileInfo).toMatchObject({ view: null, revision: 0 });
  });

  it("describes an empty tile, then the cell that settles on it", () => {
    const game = setup();
    game.run();
    game.input.pointer = game.screenOf(CELL.x, CELL.y);
    game.run();
    expect(game.tileInfo.view).toEqual({
      x: CELL.x,
      y: CELL.y,
      cell: null,
      pickup: null,
      modifiers: [],
    });
    const emptyRevision = game.tileInfo.revision;

    game.spawn(CELL);
    game.run();

    const essence = game.world.resources
      .get(EssenceCatalogResource)
      .get(CELL.essenceId);
    expect(game.tileInfo.revision).toBe(emptyRevision + 1);
    expect(game.tileInfo.view?.cell).toEqual({
      essenceName: contentMessage(
        `essences.${CELL.essenceId}.name`,
        essence.name,
      ),
      essenceColor: essence.color,
      life: CELL.life,
      maximumLife: CELL.maximumLife,
      playerId: CELL.playerId,
      capture: null,
      runner: null,
    });
  });

  it("recomputes only when the tile, the map or the cycle changes", () => {
    const game = setup();
    game.spawn(CELL);
    game.run();
    game.input.pointer = game.screenOf(CELL.x, CELL.y);
    game.run();
    const { revision, view } = game.tileInfo;

    game.run();
    expect(game.tileInfo.revision).toBe(revision);
    expect(game.tileInfo.view).toBe(view);

    // Un modificateur peut expirer avec le cycle sans que la carte change.
    game.world.resources.get(SimulationStepResource).cycle++;
    game.run();
    expect(game.tileInfo.revision).toBe(revision + 1);

    game.input.pointer = null;
    game.run();
    expect(game.tileInfo).toMatchObject({ view: null, revision: revision + 2 });
  });
});

describe("map.seed-range-extraction", () => {
  it("covers the free tiles in seed range of the selected team", () => {
    const game = setup();
    game.selectTeam(CELL.teamId);
    game.spawn({ ...CELL, behaviors: [toBehaviorInstance(SEED_RANGE)] });
    game.spawn({
      ...CELL,
      x: 15,
      y: 8,
      teamId: "team:red",
      behaviors: [toBehaviorInstance(SEED_RANGE)],
    });

    game.run();

    // Carré de rayon 1 autour de la cellule bleue, sans sa propre case.
    const covered = game.seedRange.snapshot.freeCells;
    expect(covered).toHaveLength(3 * 3 - 1);
    expect(covered).not.toContainEqual({ x: CELL.x, y: CELL.y });
    expect(covered).toContainEqual({ x: CELL.x + 1, y: CELL.y + 1 });
  });

  it("lists apart the tiles in range that a cell already takes, whoever it belongs to", () => {
    const game = setup();
    game.selectTeam(CELL.teamId);
    game.spawn({ ...CELL, behaviors: [toBehaviorInstance(SEED_RANGE)] });
    game.spawn({ ...CELL, x: CELL.x + 1, teamId: "team:red" });
    game.spawn({ ...CELL, y: CELL.y + 1 });
    // Hors de portée : n'y figure pas, même occupée.
    game.spawn({ ...CELL, x: 15, y: 8 });

    game.run();

    const { freeCells, occupiedCells } = game.seedRange.snapshot;
    // La cellule qui sème occupe sa propre case, au milieu de sa portée.
    expect(occupiedCells).toHaveLength(3);
    expect(occupiedCells).toContainEqual({ x: CELL.x, y: CELL.y });
    expect(occupiedCells).toContainEqual({ x: CELL.x + 1, y: CELL.y });
    expect(occupiedCells).toContainEqual({ x: CELL.x, y: CELL.y + 1 });
    expect(freeCells).toHaveLength(3 * 3 - occupiedCells.length);
    expect(freeCells).toContainEqual({ x: CELL.x - 1, y: CELL.y });
  });

  it("needs a selected player to show a seed range", () => {
    const game = setup();
    game.spawn({ ...CELL, behaviors: [toBehaviorInstance(SEED_RANGE)] });

    game.run();

    expect(game.seedRange.snapshot).toEqual({
      freeCells: [],
      occupiedCells: [],
    });
  });

  it("re-extracts only when the map, the cycle or the team changes", () => {
    const game = setup();
    game.selectTeam(CELL.teamId);
    game.spawn({ ...CELL, behaviors: [toBehaviorInstance(SEED_RANGE)] });
    game.run();
    const { revision, snapshot } = game.seedRange;

    game.run();
    expect(game.seedRange.revision).toBe(revision);
    expect(game.seedRange.snapshot).toBe(snapshot);

    // Un modificateur de portée peut expirer sans que la carte change.
    game.world.resources.get(SimulationStepResource).cycle++;
    game.run();
    expect(game.seedRange.revision).toBe(revision + 1);
  });
});

describe.each(["square", "hex"] as const)(
  "map.seed-range-extraction, on a map of %s cells",
  (kind) => {
    it("splits the whole range between free and occupied tiles, without overlap", () => {
      const game = setup(kind);
      const seeding = [toBehaviorInstance(SEED_RANGE)];
      game.selectTeam(CELL.teamId);
      game.spawn({ ...CELL, behaviors: seeding });
      // Dans un coin : sa portée s'arrête au bord de la carte.
      game.spawn({ ...CELL, x: 0, y: 0, behaviors: seeding });
      game.spawn({ ...CELL, x: CELL.x + 1, teamId: "team:red" });
      game.spawn({ ...CELL, x: 1, y: 0 });

      game.run();

      const keyOfCell = ({ x, y }: { x: number; y: number }) => `${x},${y}`;
      const { freeCells, occupiedCells } = game.seedRange.snapshot;
      const free = freeCells.map(keyOfCell);
      const occupied = occupiedCells.map(keyOfCell);
      const range = [...collectSeedRangeCoverage(game.world, CELL.teamId)].map(
        (index) => keyOfCell(unpackIndex(index, WIDTH)),
      );
      const spatial = game.world.resources.get(CellSpatialResource);
      const hasCell = ({ x, y }: { x: number; y: number }) =>
        spatial.getAt(x, y, WIDTH) !== undefined;

      // Ensemble, elles couvrent la portée ; aucune case n'y est deux fois.
      expect([...free, ...occupied].sort()).toEqual([...range].sort());
      expect(new Set([...free, ...occupied]).size).toBe(range.length);
      expect(occupied.length).toBeGreaterThan(0);
      expect(free.length).toBeGreaterThan(0);
      expect(occupiedCells.every(hasCell)).toBe(true);
      expect(freeCells.some(hasCell)).toBe(false);
    });
  },
);

describe("map.debug-overlay-extraction", () => {
  it("extracts nothing while the overlay is off", () => {
    const game = setup();
    game.spawn(CELL);

    game.run();

    expect(game.overlays).toMatchObject({
      reproductibility: null,
      revision: 0,
    });
  });

  it("scores every living cell for the reproductibility overlay", () => {
    const game = setup();
    game.spawn(CELL);
    game.settings.reproductibilityMapEnabled = true;

    game.run();

    expect(game.overlays.reproductibility).toEqual({
      livingCells: [{ x: CELL.x, y: CELL.y, score: CELL.reproductionPoints }],
    });
  });

  it("re-extracts only when the map or the settings change", () => {
    const game = setup();
    game.spawn(CELL);
    game.settings.reproductibilityMapEnabled = true;
    game.run();
    const { revision, reproductibility } = game.overlays;

    game.run();
    expect(game.overlays.revision).toBe(revision);
    expect(game.overlays.reproductibility).toBe(reproductibility);

    game.spawn({ ...CELL, x: 9, y: 9 });
    game.run();
    expect(game.overlays.revision).toBe(revision + 1);
    expect(game.overlays.reproductibility?.livingCells).toHaveLength(2);

    game.settings.reproductibilityMapEnabled = false;
    game.run();
    expect(game.overlays).toMatchObject({
      reproductibility: null,
      revision: revision + 2,
    });
  });
});
