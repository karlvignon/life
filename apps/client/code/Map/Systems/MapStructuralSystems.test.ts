import { describe, expect, it } from "vitest";
import {
  AttributeChangeLogResource,
  InnateModifierSourceResource,
  installAttributeState,
} from "../../Attributes/main";
import {
  BehaviorCatalogResource,
  createBehaviorCatalog,
  createEssenceCatalog,
  EssenceCatalogResource,
  EssenceRefComponentType,
  PLANTS_INNATE_MODIFIER_SOURCE,
} from "../../Plants/main";
import {
  CellChangeLogResource,
  CellCommandGatewayResource,
  CellRevisionResource,
  CellSpatialResource,
} from "../../Core/Contracts/Cell.contract";
import { Scheduler } from "../../Core/ECS/Scheduler";
import {
  SelectedPlayerResource,
  TeamCatalogResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import {
  SACRED_TREE_ESSENCE_ID,
  SPAWN_FIXTURE,
} from "@/shared/content/fixtures";
import { NEUTRAL_TEAM_ID } from "@/shared/content/teams";
import {
  createDevSettings,
  DevSettingsResource,
} from "../../Core/Contracts/DevSettings.contract";
import { World } from "../../Core/ECS/World";
import { POISON_POWER } from "@/shared/content/cards/CardPower";
import { GridPositionComponentType } from "../../Core/Contracts/Cell.contract";
import { LivingCellTag } from "../../Core/Contracts/Cell.contract";
import { MapExtractionResource } from "../Resources/MapExtraction.resource";
import { installMapResources } from "../Resources/installMapResources";
import { queueRestoreLivingCell } from "../Storage/LivingCellStorage";
import { extractLivingCellSnapshot } from "../Testing/livingCellSnapshot";
import type { CellRecord } from "../../Core/Contracts/Cell.contract";
import type { CellVisualState, MapRenderUpdate } from "../Types/Render.type";
import { MapExtractionSystem } from "./MapExtraction.system";

const CELL: CellRecord = {
  x: 1,
  y: 1,
  lifeId: "life:1",
  essenceId: "flora",
  life: 80,
  maximumLife: 100,
  reproductionPoints: 7,
  playerId: "player:1",
  teamId: "team:blue",
  behaviors: [{ behaviorId: "blind-seeding", inheritanceRemaining: 0 }],
  bornAtCycle: 0,
};

function setup(width = 4, height = 4) {
  const world = new World();
  installAttributeState(world);
  installMapResources(world, width, height);
  // L'extraction lit la vie maximale courante : il lui faut les catalogues.
  const behaviors = createBehaviorCatalog([POISON_POWER.behavior]);
  world.resources.add(BehaviorCatalogResource, behaviors);
  world.resources.add(EssenceCatalogResource, createEssenceCatalog(behaviors));
  world.resources.add(
    InnateModifierSourceResource,
    PLANTS_INNATE_MODIFIER_SOURCE,
  );
  const scheduler = new Scheduler().addSystem(new MapExtractionSystem());
  return { world, scheduler };
}

/** Fait apparaître une cellule par le chemin de la réplique : le gateway. */
function spawnCell(world: World, cell: CellRecord): void {
  const commands = world.commands();
  world.resources
    .get(CellCommandGatewayResource)
    .restore(world, commands, cell);
  commands.flush();
}

/** Les cellules de la mise à jour en attente, image complète ou delta. */
function pendingCells(world: World): ReadonlyArray<CellVisualState> {
  const update = world.resources.get(MapExtractionResource)
    .pendingUpdate as MapRenderUpdate | null;
  if (!update) return [];
  return update.kind === "full"
    ? update.snapshot.livingCells
    : update.delta.changedCells;
}

function despawnCellAt(world: World, x: number, y: number): void {
  const entity = world.resources.get(CellSpatialResource).getAt(x, y, 4)!;
  const commands = world.commands();
  world.resources
    .get(CellCommandGatewayResource)
    .despawn(world, commands, entity);
  commands.flush();
}

describe("the cells of the map and their extraction", () => {
  it("creates exactly one composed entity for a living cell", () => {
    const { world, scheduler } = setup();
    spawnCell(world, CELL);

    scheduler.run(world);

    const spatial = world.resources.get(CellSpatialResource);
    expect(spatial.size).toBe(1);
    const entity = spatial.getAt(1, 1, 4)!;
    expect(world.hasComponent(entity, LivingCellTag)).toBe(true);
    expect(world.requireComponent(entity, GridPositionComponentType)).toEqual({
      x: 1,
      y: 1,
    });
    expect(world.requireComponent(entity, EssenceRefComponentType)).toEqual({
      essenceId: "flora",
    });
    expect(extractLivingCellSnapshot(world, entity)).toMatchObject({
      entityId: entity,
      lifeId: "life:1",
      playerId: "player:1",
      behaviorIds: ["blind-seeding"],
    });
    expect(world.resources.get(CellRevisionResource).current).toBe(1);
    // Le tampon de changements est consommé par l'extraction de rendu.
    expect(world.resources.get(CellChangeLogResource).size).toBe(0);
    expect(
      world.resources.get(MapExtractionResource).pendingUpdate,
    ).toMatchObject({ kind: "full", snapshot: { revision: 1 } });
  });

  it("reserves the index before flush and rolls it back on discard", () => {
    const { world } = setup();
    const commands = world.commands();
    queueRestoreLivingCell(world, commands, CELL);
    expect(() => queueRestoreLivingCell(world, commands, CELL)).toThrow(
      /already occupied/,
    );

    commands.discard();

    expect(world.resources.get(CellSpatialResource).size).toBe(0);
    expect([...world.query(LivingCellTag)]).toHaveLength(0);
  });

  it("tells what the behaviors of a cell show", () => {
    const { world, scheduler } = setup();
    const poisoned = [
      ...CELL.behaviors,
      { behaviorId: POISON_POWER.behavior.id, inheritanceRemaining: 0 },
    ];
    spawnCell(world, { ...CELL, behaviors: poisoned });
    spawnCell(world, { ...CELL, x: 2, lifeId: "life:2" });
    scheduler.run(world);

    const displaysAt = (x: number) =>
      pendingCells(world).find((cell) => cell.x === x)?.behaviorDisplays;
    expect(displaysAt(1)).toEqual([POISON_POWER.behavior.display]);
    // Le semis à l'aveugle ne se montre pas.
    expect(displaysAt(2)).toEqual([]);
  });

  it("extracts a full visual update first, then only deltas", () => {
    const { world, scheduler } = setup();
    const extraction = world.resources.get(MapExtractionResource);
    const floraColor = world.resources
      .get(EssenceCatalogResource)
      .get("flora").color;
    spawnCell(world, CELL);
    scheduler.run(world);

    expect(extraction.pendingUpdate).toEqual({
      kind: "full",
      snapshot: {
        revision: 1,
        gridWidth: 4,
        gridHeight: 4,
        cellSize: 16,
        livingCells: [
          {
            x: 1,
            y: 1,
            alive: true,
            fillColor: floraColor,
            coreColor: null,
            lifeRatio: 0.8,
            growthRatio: 1,
            nextGrowthRatio: 1,
            kind: "plant",
            essenceColor: floraColor,
            familyId: "flora",
            teamColor: null,
            behaviorDisplays: [],
          },
        ],
      },
    });

    // Le renderer consomme la mise à jour ; la suite arrive en delta.
    extraction.pendingUpdate = null;
    scheduler.run(world);
    expect(extraction.pendingUpdate).toBeNull();

    despawnCellAt(world, 1, 1);
    spawnCell(world, { ...CELL, x: 2, y: 0 });
    scheduler.run(world);

    const update = extraction.pendingUpdate as MapRenderUpdate | null;
    const delta = update?.kind === "delta" ? update.delta : null;
    expect(delta).not.toBeNull();
    expect(delta?.changedCells).toHaveLength(2);
    expect(delta?.changedCells).toContainEqual({
      x: 2,
      y: 0,
      alive: true,
      fillColor: floraColor,
      coreColor: null,
      lifeRatio: 0.8,
      growthRatio: 1,
      nextGrowthRatio: 1,
      kind: "plant",
      essenceColor: floraColor,
      familyId: "flora",
      teamColor: null,
      behaviorDisplays: [],
    });
    expect(delta?.changedCells).toContainEqual(
      expect.objectContaining({ x: 1, y: 1, alive: false }),
    );
    expect(world.resources.get(CellChangeLogResource).size).toBe(0);
  });

  it("redraws a cell whose displayed attributes changed, and only then", () => {
    const { world, scheduler } = setup();
    const extraction = world.resources.get(MapExtractionResource);
    const changes = world.resources.get(AttributeChangeLogResource);
    spawnCell(world, CELL);
    scheduler.run(world);
    extraction.pendingUpdate = null;
    const entity = world.resources
      .get(CellSpatialResource)
      .getAt(CELL.x, CELL.y, 4);
    if (entity === undefined) throw new Error("expected a cell");

    // La reproductibilité ne se dessine pas sur la carte.
    changes.mark(entity, "reproductionPoints");
    scheduler.run(world);
    expect(extraction.pendingUpdate).toBeNull();
    expect(changes.size).toBe(0);

    // Le rendu n'écrit rien : il relit la valeur courante de ce qui a changé.
    for (const attribute of ["life", "maximumLife"] as const) {
      changes.mark(entity, attribute);
      scheduler.run(world);
      const update = extraction.pendingUpdate as MapRenderUpdate | null;
      expect(update?.kind === "delta" ? update.delta.changedCells : []).toEqual(
        [expect.objectContaining({ x: CELL.x, y: CELL.y, alive: true })],
      );
      extraction.pendingUpdate = null;
    }
  });

  it("paints enemy cells in their team color around their essence color", () => {
    const { world, scheduler } = setup();
    const extraction = world.resources.get(MapExtractionResource);
    const essenceColor = world.resources
      .get(EssenceCatalogResource)
      .get(CELL.essenceId).color;
    const teams = [
      { id: "team:blue", label: "Blue", color: 0x0000ff },
      { id: "team:red", label: "Red", color: 0xff0000 },
    ];
    world.resources.add(
      TeamCatalogResource,
      new Map(teams.map((team) => [team.id, team])),
    );
    const [blue, red] = teams.map(({ id }) => {
      const entity = world.createEntity();
      world.addComponent(entity, TeamMembershipComponentType, { teamId: id });
      return entity;
    });
    const selected = { entity: blue };
    world.resources.add(SelectedPlayerResource, selected);
    spawnCell(world, CELL);
    spawnCell(world, { ...CELL, x: 2, lifeId: "life:2", teamId: "team:red" });
    spawnCell(world, {
      ...CELL,
      x: 3,
      lifeId: "life:3",
      teamId: NEUTRAL_TEAM_ID,
    });
    const colorsAt = (x: number) => {
      const update = extraction.pendingUpdate as MapRenderUpdate | null;
      const cells = update?.kind === "full" ? update.snapshot.livingCells : [];
      const cell = cells.find((candidate) => candidate.x === x);
      return [cell?.fillColor, cell?.coreColor];
    };

    scheduler.run(world);
    expect(colorsAt(1)).toEqual([essenceColor, null]);
    expect(colorsAt(2)).toEqual([0xff0000, essenceColor]);
    expect(colorsAt(3)).toEqual([essenceColor, null]);

    // Changer de joueur échange les camps : tout est redessiné.
    extraction.pendingUpdate = null;
    selected.entity = red;
    scheduler.run(world);
    expect(colorsAt(1)).toEqual([0x0000ff, essenceColor]);
    expect(colorsAt(2)).toEqual([essenceColor, null]);
  });

  it("tells a plant from the fixtures the game places itself", () => {
    const { world, scheduler } = setup();
    const extraction = world.resources.get(MapExtractionResource);
    const kindAt = (x: number) =>
      pendingCells(world).find((cell) => cell.x === x)?.kind;
    spawnCell(world, CELL);
    spawnCell(world, {
      ...CELL,
      x: 2,
      lifeId: "life:2",
      essenceId: SPAWN_FIXTURE.essenceId,
      behaviors: [],
    });

    scheduler.run(world);
    expect(kindAt(CELL.x)).toBe("plant");
    expect(kindAt(2)).toBe("spawn");

    // Un delta le dit aussi : la nature d'une case peut changer en cours de partie.
    extraction.pendingUpdate = null;
    spawnCell(world, {
      ...CELL,
      x: 3,
      lifeId: "life:3",
      essenceId: SACRED_TREE_ESSENCE_ID,
      teamId: NEUTRAL_TEAM_ID,
      behaviors: [],
    });
    scheduler.run(world);
    const update = extraction.pendingUpdate as MapRenderUpdate | null;
    expect(update?.kind).toBe("delta");
    expect(kindAt(3)).toBe("sacred-tree");
  });

  it("gives each cell the color of its essence and of its team, whoever looks at it", () => {
    const { world, scheduler } = setup();
    const extraction = world.resources.get(MapExtractionResource);
    const essenceColor = world.resources
      .get(EssenceCatalogResource)
      .get(CELL.essenceId).color;
    const teams = [
      { id: "team:blue", label: "Blue", color: 0x0000ff },
      { id: "team:red", label: "Red", color: 0xff0000 },
    ];
    world.resources.add(
      TeamCatalogResource,
      new Map(teams.map((team) => [team.id, team])),
    );
    const blue = world.createEntity();
    world.addComponent(blue, TeamMembershipComponentType, {
      teamId: "team:blue",
    });
    world.resources.add(SelectedPlayerResource, { entity: blue });
    const settings = createDevSettings();
    world.resources.add(DevSettingsResource, settings);
    spawnCell(world, CELL);
    spawnCell(world, { ...CELL, x: 2, lifeId: "life:2", teamId: "team:red" });
    // Une équipe absente du catalogue : la cellule n'est à personne.
    spawnCell(world, {
      ...CELL,
      x: 3,
      lifeId: "life:3",
      teamId: NEUTRAL_TEAM_ID,
    });
    const identityAt = (x: number) => {
      const cell = pendingCells(world).find((candidate) => candidate.x === x);
      return [cell?.fillColor, cell?.essenceColor, cell?.teamColor];
    };

    scheduler.run(world);
    expect(identityAt(1)).toEqual([essenceColor, essenceColor, 0x0000ff]);
    // Adverse : remplie de la couleur de son équipe, son essence reste dite.
    expect(identityAt(2)).toEqual([0xff0000, essenceColor, 0xff0000]);
    expect(identityAt(3)).toEqual([essenceColor, essenceColor, null]);

    // Le réglage de debug change le remplissage, pas l'identité.
    extraction.pendingUpdate = null;
    settings.teamColorsEnabled = true;
    scheduler.run(world);
    expect(identityAt(1)).toEqual([0x0000ff, essenceColor, 0x0000ff]);
    expect(identityAt(2)).toEqual([0xff0000, essenceColor, 0xff0000]);
    expect(identityAt(3)).toEqual([essenceColor, essenceColor, null]);
  });

  it("refuses a cell outside the grid", () => {
    const { world, scheduler } = setup();

    expect(() => spawnCell(world, { ...CELL, x: 4 })).toThrow(RangeError);
    scheduler.run(world);
    expect(world.resources.get(CellSpatialResource).size).toBe(0);
  });
});
