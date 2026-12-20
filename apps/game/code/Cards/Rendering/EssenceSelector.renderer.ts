import {
  Container,
  FederatedPointerEvent,
  Graphics,
  Rectangle,
  Text,
} from "pixi.js";
import type { BirthShapeId } from "@/shared/contracts/BirthShape";
import type { CardEvents } from "../Types/CardUi.type";
import type {
  EssenceFamily,
  EssenceFamilyId,
  ParentLayoutBounds,
} from "../Types/CardUi.type";
import { BirthShapeSelectorRenderer } from "./BirthShapeSelector.renderer";
import { CARD_VIEW_HEIGHT } from "./Card.renderer";

const PANEL_PADDING = 12;
const PANEL_MARGIN = 12;
const PANEL_GAP = 8;
const BUTTON_COLUMNS = 2;
const BIRTH_SHAPE_COLUMNS = 3;
const BIRTH_SHAPE_BUTTON_MIN_WIDTH = 90;
// Place laissée à la main de cartes, marge et survol compris.
const CARD_HAND_RESERVED_HEIGHT = CARD_VIEW_HEIGHT + 22;
const TOP_LEFT_UI_RESERVED_HEIGHT = 380;
const BOTTOM_LEFT_UI_RESERVED_HEIGHT = 110;
const PANEL_BACKGROUND = 0x111827;
const PANEL_BORDER = 0x374151;
const TEXT_COLOR = 0xf9fafb;

const BUTTON_WIDTH = 152;
const BUTTON_HEIGHT = 32;
const BUTTON_PADDING = 8;
const BUTTON_BACKGROUND = 0x1f2937;
const BUTTON_BACKGROUND_ACTIVE = 0x273548;
const BUTTON_BORDER = 0x374151;
const SWATCH_SIZE = 12;

class EssenceButtonRenderer extends Container {
  private readonly definition: EssenceFamily;
  private readonly events: CardEvents;
  private readonly background = new Graphics();
  private active = false;

  constructor(definition: EssenceFamily, events: CardEvents) {
    super();

    this.definition = definition;
    this.events = events;

    const swatch = new Graphics()
      .roundRect(0, 0, SWATCH_SIZE, SWATCH_SIZE, 3)
      .fill(definition.essence.color);
    swatch.position.set(BUTTON_PADDING, (BUTTON_HEIGHT - SWATCH_SIZE) / 2);

    const label = new Text({
      text: definition.label,
      style: {
        fill: TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 12,
      },
    });
    label.position.set(
      BUTTON_PADDING + SWATCH_SIZE + 8,
      (BUTTON_HEIGHT - label.height) / 2,
    );

    this.addChild(this.background, swatch, label);
    this.redraw();

    this.eventMode = "static";
    this.cursor = "pointer";
    this.hitArea = new Rectangle(0, 0, BUTTON_WIDTH, BUTTON_HEIGHT);
    this.on("pointerdown", this.onPointerDown);
  }

  getEssenceId(): EssenceFamilyId {
    return this.definition.id;
  }

  setActive(active: boolean): void {
    if (this.active === active) {
      return;
    }

    this.active = active;
    this.redraw();
  }

  destroy(): void {
    this.off("pointerdown", this.onPointerDown);
    super.destroy({ children: true });
  }

  private readonly onPointerDown = (event: FederatedPointerEvent): void => {
    event.stopPropagation();
    this.events.emit("essence:select", {
      essenceId: this.definition.id,
    });
  };

  private redraw(): void {
    this.background.clear();
    this.background
      .roundRect(0, 0, BUTTON_WIDTH, BUTTON_HEIGHT, 6)
      .fill(this.active ? BUTTON_BACKGROUND_ACTIVE : BUTTON_BACKGROUND)
      .stroke({
        width: this.active ? 2 : 1,
        color: this.active ? this.definition.essence.color : BUTTON_BORDER,
      });
  }
}

export class EssenceSelectorRenderer extends Container {
  private readonly background = new Graphics();
  private readonly buttons: EssenceButtonRenderer[];
  private readonly birthShapeSelector: BirthShapeSelectorRenderer;

  constructor(
    private readonly definitions: ReadonlyArray<EssenceFamily>,
    events: CardEvents,
  ) {
    super();

    const title = new Text({
      text: "Essence",
      style: {
        fill: TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 14,
        fontWeight: "bold",
      },
    });
    title.position.set(PANEL_PADDING, PANEL_PADDING);

    this.buttons = definitions.map(
      (definition) => new EssenceButtonRenderer(definition, events),
    );

    const buttonsY = PANEL_PADDING + title.height + PANEL_GAP;
    for (const [index, button] of this.buttons.entries()) {
      const column = index % BUTTON_COLUMNS;
      const row = Math.floor(index / BUTTON_COLUMNS);
      button.position.set(
        PANEL_PADDING + column * (BUTTON_WIDTH + PANEL_GAP),
        buttonsY + row * (BUTTON_HEIGHT + PANEL_GAP),
      );
    }

    const columnCount = Math.min(BUTTON_COLUMNS, this.buttons.length);
    const rowCount = Math.ceil(this.buttons.length / BUTTON_COLUMNS);
    const panelWidth =
      PANEL_PADDING * 2 +
      columnCount * BUTTON_WIDTH +
      Math.max(0, columnCount - 1) * PANEL_GAP;
    const buttonsBottom =
      buttonsY +
      rowCount * BUTTON_HEIGHT +
      Math.max(0, rowCount - 1) * PANEL_GAP;

    // Forme de naissance de la famille sélectionnée, sous les familles.
    const innerWidth = panelWidth - PANEL_PADDING * 2;
    this.birthShapeSelector = new BirthShapeSelectorRenderer(events, {
      width: innerWidth,
      buttonHeight: BUTTON_HEIGHT,
      columns: Math.max(
        1,
        Math.min(
          BIRTH_SHAPE_COLUMNS,
          Math.floor(innerWidth / BIRTH_SHAPE_BUTTON_MIN_WIDTH),
        ),
      ),
      gap: PANEL_GAP,
    });
    const separatorY = buttonsBottom + PANEL_GAP;
    this.birthShapeSelector.position.set(PANEL_PADDING, separatorY + PANEL_GAP);
    const panelHeight =
      separatorY +
      PANEL_GAP +
      this.birthShapeSelector.contentHeight +
      PANEL_PADDING;
    this.background
      .roundRect(0, 0, panelWidth, panelHeight, 6)
      .fill(PANEL_BACKGROUND)
      .stroke({ width: 1, color: PANEL_BORDER })
      .moveTo(PANEL_PADDING, separatorY)
      .lineTo(panelWidth - PANEL_PADDING, separatorY)
      .stroke({ width: 1, color: PANEL_BORDER });

    this.addChild(
      this.background,
      title,
      ...this.buttons,
      this.birthShapeSelector,
    );
  }

  /** `shapeId` absent : la famille sélectionnée ne suit aucune forme. */
  syncBirthShape(
    familyId: EssenceFamilyId,
    shapeId: BirthShapeId | undefined,
  ): void {
    const family = this.definitions.find(({ id }) => id === familyId);
    this.birthShapeSelector.sync(
      family && shapeId
        ? { familyId, color: family.essence.color, shapeId }
        : null,
    );
  }

  syncSelectedEssence(selectedId: EssenceFamilyId): void {
    for (const button of this.buttons) {
      button.setActive(button.getEssenceId() === selectedId);
    }
  }

  layoutWithinParent(bounds: ParentLayoutBounds): void {
    const localBounds = this.getLocalBounds();
    const availableWidth = Math.max(1, bounds.width - PANEL_MARGIN * 2);
    const availableHeight = Math.max(
      1,
      bounds.height -
        TOP_LEFT_UI_RESERVED_HEIGHT -
        BOTTOM_LEFT_UI_RESERVED_HEIGHT,
    );
    const scale = Math.min(
      1,
      availableWidth / localBounds.width,
      availableHeight / localBounds.height,
    );
    this.scale.set(scale);
    const height = localBounds.height * scale;
    // Centré dans la zone libre, mais remonté au besoin pour ne pas couvrir la
    // main de cartes.
    const centeredY =
      TOP_LEFT_UI_RESERVED_HEIGHT + (availableHeight - height) / 2;
    const aboveHandY = bounds.height - CARD_HAND_RESERVED_HEIGHT - height;
    this.position.set(
      PANEL_MARGIN,
      Math.max(TOP_LEFT_UI_RESERVED_HEIGHT, Math.min(centeredY, aboveHandY)),
    );
  }

  destroy(): void {
    super.destroy({ children: true });
  }
}
