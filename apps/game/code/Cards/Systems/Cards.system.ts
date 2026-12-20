import {
  Application,
  Container,
  FederatedPointerEvent,
  Rectangle,
} from "pixi.js";
import type { EventBus } from "../../Core/Infrastructure/EventBus";
import type { GameEventMap } from "../../Core/Types/GameEvents.type";
import type { PlacementActor } from "@/shared/contracts/Player";
import type { Placeable } from "../Model/Placeable";
import { GAME_COMMANDS } from "../../Core/Types/Controls.type";
import {
  ControlsComponent,
  type ControlsReader,
} from "../../Core/Components/Controls.component";
import type { MapSystem } from "../../Map/main";
import { CardSelectorRenderer } from "../Rendering/CardSelector.renderer";
import {
  CARDS,
  DEFAULT_ESSENCE_DEFINITION,
  ESSENCE_DEFINITIONS,
  getCard,
  getEssenceDefinition,
} from "../constants";
import { createTypedEventBus } from "../../Core/Infrastructure/TypedEventBus";
import type { CellCreatorEventMap } from "../Types/CardUi.type";
import { CardSelectionModel } from "../Model/CardSelection";
import { EssenceSelectorRenderer } from "../Rendering/EssenceSelector.renderer";
import { PlaceablePreviewRenderer } from "../Rendering/PlaceablePreview.renderer";

export class CardsSystem {
  private readonly app: Application;
  private readonly gameEventBus: EventBus;
  private readonly mapController: MapSystem;
  private readonly uiRootsToIgnore: Container[] = [];
  private readonly cardSelection = new CardSelectionModel(
    DEFAULT_ESSENCE_DEFINITION,
  );
  private readonly events = createTypedEventBus<CellCreatorEventMap>();
  private readonly uiRoot: Container;
  private readonly view: CardSelectorRenderer;
  private readonly essenceSelectorView: EssenceSelectorRenderer;
  private readonly previewView = new PlaceablePreviewRenderer();
  private readonly unsubscribeCardStaminaCostChanged: () => void;
  private readonly unsubscribeControlBindingChanged: () => void;
  private staminaCostDisabled = false;

  private readonly onResize = (): void => {
    this.layout();
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (
      event.code !==
        this.controls.getBinding(GAME_COMMANDS.rotatePlacementClockwise).code ||
      event.repeat ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      this.isKeyboardInputTarget(event.target) ||
      !this.cardSelection.getSelectedPlaceable()
    ) {
      return;
    }

    event.preventDefault();
    this.rotatePlacementClockwise();
  };

  private readonly onMapPointerDown = (event: FederatedPointerEvent): void => {
    if (
      event.button !==
        this.controls.getBinding(GAME_COMMANDS.placeSelectedCard).button ||
      this.isPointerOnUi(event)
    ) {
      return;
    }

    this.updatePreviewOrigin(event.global.x, event.global.y);
    const placement = this.cardSelection.createPlacement();
    const staminaCost = this.cardSelection.getSelectedCardStaminaCost();
    if (!placement || staminaCost === null) {
      return;
    }

    this.placeCard(placement, staminaCost);
  };

  private placeCard(placeable: Placeable, staminaCost: number): void {
    const playerId = this.placementActor.getPlayerId();

    if (!this.mapController.canPlacePlaceable(placeable, playerId)) {
      return;
    }
    if (
      !this.staminaCostDisabled &&
      !this.placementActor.canSpendStamina(staminaCost)
    ) {
      return;
    }
    if (!this.mapController.placePlaceable(placeable, playerId)) {
      return;
    }
    if (!this.staminaCostDisabled) {
      this.placementActor.trySpendStamina(staminaCost);
    }
  }

  constructor(
    app: Application,
    gameEventBus: EventBus,
    mapController: MapSystem,
    private readonly placementActor: PlacementActor,
    private readonly controls: ControlsReader = new ControlsComponent(),
  ) {
    this.app = app;
    this.gameEventBus = gameEventBus;
    this.mapController = mapController;

    this.uiRoot = new Container();
    this.uiRoot.label = "cellCreatorUiRoot";
    this.app.stage.addChild(this.uiRoot);
    this.uiRootsToIgnore.push(this.uiRoot);

    this.view = new CardSelectorRenderer(
      CARDS,
      this.events,
      this.controls.getBinding(GAME_COMMANDS.rotatePlacementClockwise).label,
    );
    this.essenceSelectorView = new EssenceSelectorRenderer(
      ESSENCE_DEFINITIONS,
      this.events,
    );
    this.uiRoot.addChild(this.view, this.essenceSelectorView);
    this.syncSelectionViews();

    this.bindEvents();
    this.unsubscribeCardStaminaCostChanged = this.gameEventBus.on<
      GameEventMap["dev:card-stamina-cost-changed"]
    >("dev:card-stamina-cost-changed", ({ disabled }) => {
      this.staminaCostDisabled = disabled;
    });
    this.unsubscribeControlBindingChanged = this.controls.onBindingChanged(
      ({ command }) => {
        if (command !== GAME_COMMANDS.rotatePlacementClockwise) {
          return;
        }

        this.view.syncRotationShortcut(
          this.controls.getBinding(GAME_COMMANDS.rotatePlacementClockwise)
            .label,
        );
        this.layout();
      },
    );
    this.layout();

    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKeyDown);
    this.app.renderer.events.rootBoundary.dispatch.on(
      "pointerdown",
      this.onMapPointerDown,
    );
  }

  registerUiRootToIgnore(root: Container): void {
    this.uiRootsToIgnore.push(root);
  }

  getUiRoot(): Container {
    return this.uiRoot;
  }

  needsRender(): boolean {
    return this.cardSelection.getSelectedPlaceable() !== null;
  }

  render(): void {
    const overlay = this.mapController.getOverlayLayer();

    if (!overlay) {
      return;
    }

    if (!this.cardSelection.getSelectedPlaceable()) {
      if (this.previewView.parent) {
        overlay.removeChild(this.previewView);
      }
      this.previewView.visible = false;
      return;
    }

    const pointer = this.app.renderer.events.pointer.global;
    this.updatePreviewOrigin(pointer.x, pointer.y);

    if (this.previewView.parent !== overlay) {
      overlay.addChild(this.previewView);
    }

    const cellSize = this.mapController.getCellSize();
    this.previewView.syncPreview(
      this.cardSelection.getPreviewPlaceable(),
      cellSize,
    );
  }

  destroy(): void {
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onKeyDown);
    this.app.renderer.events.rootBoundary.dispatch.off(
      "pointerdown",
      this.onMapPointerDown,
    );
    this.unsubscribeCardStaminaCostChanged();
    this.unsubscribeControlBindingChanged();
    this.events.destroy();

    this.previewView.destroy();
    this.view.destroy({ children: true });
    this.essenceSelectorView.destroy();
    this.uiRoot.removeChild(this.view);
    this.uiRoot.removeChild(this.essenceSelectorView);
    this.uiRoot.destroy({ children: true });
    this.app.stage.removeChild(this.uiRoot);
  }

  private bindEvents(): void {
    this.events.on("card:select", ({ cardId }) => {
      const card = getCard(cardId);
      if (!card) {
        return;
      }

      this.cardSelection.toggleSelectedCard(card);
      this.publishSelectedPlaceable();
      this.syncSelectionViews();
    });

    this.events.on("essence:select", ({ essenceId }) => {
      const definition = getEssenceDefinition(essenceId);
      if (!definition) {
        return;
      }

      this.cardSelection.setSelectedEssence(definition);
      this.publishSelectedPlaceable();
      this.syncSelectionViews();
      this.layout();
    });

    this.events.on(GAME_COMMANDS.rotatePlacementClockwise, () => {
      this.rotatePlacementClockwise();
    });

    this.events.on("map:clear", () => {
      this.mapController.clearMap();
      this.cardSelection.clearSelectedCard();
      this.publishSelectedPlaceable();
      this.syncSelectionViews();
    });
  }

  private publishSelectedPlaceable(): void {
    this.gameEventBus.emit<GameEventMap["game:placeable-selected"]>(
      "game:placeable-selected",
      { placeable: this.cardSelection.getSelectedPlaceable() },
    );
  }

  private syncSelectionViews(): void {
    this.view.syncSelectedEssence(
      this.cardSelection.getSelectedEssenceDefinition().id,
    );
    this.view.syncSelectedCard(this.cardSelection.getSelectedCardId());
    this.view.syncRotation(
      this.cardSelection.getPlacementRotation(),
      this.cardSelection.getSelectedPlaceable() !== null,
    );
    this.essenceSelectorView.syncSelectedEssence(
      this.cardSelection.getSelectedEssenceDefinition().id,
    );
  }

  private rotatePlacementClockwise(): void {
    if (!this.cardSelection.getSelectedPlaceable()) {
      return;
    }

    this.cardSelection.rotatePlacementClockwise();
    this.publishSelectedPlaceable();
    this.syncSelectionViews();
  }

  private isKeyboardInputTarget(target: EventTarget | null): boolean {
    return (
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement)
    );
  }

  private updatePreviewOrigin(globalX: number, globalY: number): void {
    if (!this.cardSelection.getSelectedPlaceable()) {
      return;
    }

    const gridPosition = this.mapController.screenToGrid(globalX, globalY);
    this.cardSelection.setPreviewOrigin(gridPosition);
  }

  private isPointerOnUi(event: FederatedPointerEvent): boolean {
    let node = event.target as Container | null;

    while (node) {
      if (this.uiRootsToIgnore.includes(node)) {
        return true;
      }
      node = node.parent;
    }

    return false;
  }

  private layout(): void {
    const width = this.app.screen.width;
    const height = this.app.screen.height;

    this.uiRoot.hitArea = new Rectangle(0, 0, width, height);
    this.view.layoutWithinParent({ width, height });
    this.essenceSelectorView.layoutWithinParent({ width, height });
    this.app.stage.addChild(this.uiRoot);
  }
}
