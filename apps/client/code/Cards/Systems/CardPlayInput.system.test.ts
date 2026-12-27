import { describe, expect, it } from "vitest";
import { CellGridResource } from "../../Core/Contracts/Cell.contract";
import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import { Scheduler } from "../../Core/ECS/Scheduler";
import { SystemPhase } from "../../Core/ECS/System";
import { World } from "../../Core/ECS/World";
import { Controls } from "../../Core/Resources/Controls.resource";
import {
  ControlsResource,
  createInputState,
  InputStateResource,
} from "../../Core/Runtime/ClientResources";
import {
  DEFAULT_GAME_CONTROLS,
  GAME_COMMANDS,
} from "../../Core/Types/Controls.type";
import {
  installMapResources,
  MapPickingResource,
  MapViewportResource,
} from "../../Map/main";
import { createEssenceCatalog } from "../../Plants/main";
import { CardCatalog } from "../Resources/CardCatalog.resource";
import {
  CardCommandQueue,
  CardCommandQueueResource,
} from "../Resources/CardCommandQueue.resource";
import {
  CardSelection,
  CardSelectionResource,
} from "../Resources/CardSelection.resource";
import { CARDS_SYSTEMS } from "../SystemNames";
import { CardPlayInputSystem } from "./CardPlayInput.system";

const WIDTH = 12;
const HEIGHT = 8;
const PLAYER_ID = "player:1";

/**
 * Un joueur, une carte déjà sélectionnée, et le seul système de pose : la
 * sélection est écrite par le test, à la place de `cards.selection-input`.
 */
function setup() {
  const world = new World();
  installMapResources(world, WIDTH, HEIGHT);
  const catalog = new CardCatalog(createEssenceCatalog());
  const card = catalog.cards[0]!;
  const selection = new CardSelection(
    catalog.getFamily(card.familyId)!,
    world.resources.get(CellGridResource).geometry,
  );
  selection.toggleSelectedCard(card);
  const queue = new CardCommandQueue();
  const input = createInputState();
  world.resources.add(CardSelectionResource, selection);
  world.resources.add(CardCommandQueueResource, queue);
  world.resources.add(InputStateResource, input);
  world.resources.add(ControlsResource, new Controls());
  const player = world.createEntity();
  world.addComponent(player, PlayerIdentityComponentType, {
    playerId: PLAYER_ID,
    label: PLAYER_ID,
  });
  world.addComponent(player, TeamMembershipComponentType, {
    teamId: "team:blue",
  });
  world.resources.add(SelectedPlayerResource, { entity: player });
  const scheduler = new Scheduler()
    // Le système de pose s'ordonne après celui de la sélection.
    .addSystem({
      name: CARDS_SYSTEMS.selectionInput,
      phase: SystemPhase.Input,
      execute: () => {},
    })
    .addSystem(new CardPlayInputSystem());
  return {
    world,
    card,
    selection,
    /** Clic du bouton de pose sur ce point de l'écran, hors interface. */
    placeClick(point: { x: number; y: number }): void {
      input.pointerPresses.push({
        button: DEFAULT_GAME_CONTROLS[GAME_COMMANDS.placeSelectedCard].button,
        x: point.x,
        y: point.y,
        overUi: false,
      });
    },
    /** Point de l'écran où la carte à plat montre le centre de cette case. */
    screenOf(x: number, y: number) {
      const viewport = world.resources.get(MapViewportResource);
      const center = viewport.display.cellCenter(x, y);
      return {
        x: viewport.originX + center.x * viewport.scale,
        y: viewport.originY + center.y * viewport.scale,
      };
    },
    /** Fait tourner la frame et rend les commandes qu'elle a déposées. */
    run() {
      scheduler.run(world);
      return queue.drain();
    },
  };
}

describe("cards.play-input", () => {
  it("plays the selected card on the clicked cell of a flat map", () => {
    const game = setup();

    game.placeClick(game.screenOf(4, 6));

    expect(game.run()).toEqual([
      {
        kind: "play-card",
        playerId: PLAYER_ID,
        cardId: game.card.id,
        origin: { x: 4, y: 6 },
        rotation: game.selection.getPlacementRotation(),
      },
    ]);
  });

  it("plays the card on the cell the picking of the map finds, however the map is projected", () => {
    const game = setup();
    const asked: Array<{ x: number; y: number }> = [];
    game.world.resources.set(MapPickingResource, {
      cellAt: (x, y) => {
        asked.push({ x, y });
        return { x: 7, y: 2 };
      },
    });
    const click = game.screenOf(4, 6);

    game.placeClick(click);
    const commands = game.run();

    // La visée reçoit le point du clic, et c'est sa case qui est jouée.
    expect(asked).toEqual([click]);
    expect(commands).toEqual([
      expect.objectContaining({
        kind: "play-card",
        cardId: game.card.id,
        origin: { x: 7, y: 2 },
      }),
    ]);
  });

  it("plays nothing where the picking of the map finds no cell", () => {
    const game = setup();
    game.world.resources.set(MapPickingResource, { cellAt: () => null });

    game.placeClick(game.screenOf(4, 6));

    expect(game.run()).toEqual([]);
  });

  it("does not ask the picking while no card is selected", () => {
    const game = setup();
    let asked = 0;
    game.world.resources.set(MapPickingResource, {
      cellAt: () => {
        asked++;
        return { x: 7, y: 2 };
      },
    });
    game.selection.clearSelectedCard();

    game.placeClick(game.screenOf(4, 6));

    expect(game.run()).toEqual([]);
    expect(asked).toBe(0);
  });
});
