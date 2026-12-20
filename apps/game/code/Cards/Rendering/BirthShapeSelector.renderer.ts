import {
  Container,
  FederatedPointerEvent,
  Graphics,
  Rectangle,
  Text,
} from "pixi.js";
import {
  BIRTH_SHAPE_IDS,
  BIRTH_SHAPES,
  layoutBirthShape,
  type BirthShapeId,
} from "@/shared/contracts/BirthShape";
import type { CardEvents, EssenceFamilyId } from "../Types/CardUi.type";

const TITLE_GAP = 8;
const TEXT_COLOR = 0xf9fafb;
const TITLE_COLOR = 0xaab4c4;
const BUTTON_PADDING = 8;
const BUTTON_BACKGROUND = 0x1f2937;
const BUTTON_BACKGROUND_ACTIVE = 0x273548;
const BUTTON_BORDER = 0x374151;
const DISABLED_OPACITY = 0.45;
const ICON_LABEL_GAP = 6;
const ICON_CELL_SIZE = 4;
const ICON_CELL_GAP = 1;
const ICON_EMPTY_COLOR = 0x374151;
const ICON_PARENT_COLOR_DISABLED = 0x6b7280;
const ICON_BIRTH_COLOR = 0xf7c65c;

export interface BirthShapeSelectorLayout {
  /** Largeur à remplir : les boutons d'une ligne se la partagent. */
  readonly width: number;
  readonly buttonHeight: number;
  readonly columns: number;
  readonly gap: number;
}

/** Famille dont on règle la forme de naissance, et sa forme courante. */
export interface BirthShapeSelection {
  readonly familyId: EssenceFamilyId;
  readonly color: number;
  readonly shapeId: BirthShapeId;
}

class BirthShapeButtonRenderer extends Container {
  private readonly background = new Graphics();
  private readonly icon = new Graphics();
  private selection: BirthShapeSelection | null = null;

  constructor(
    private readonly shapeId: BirthShapeId,
    private readonly events: CardEvents,
    private readonly buttonWidth: number,
    private readonly buttonHeight: number,
  ) {
    super();

    const { width, height } = layoutBirthShape(shapeId);
    const iconWidth = iconExtent(width);
    this.icon.position.set(
      BUTTON_PADDING,
      (buttonHeight - iconExtent(height)) / 2,
    );

    const label = new Text({
      text: BIRTH_SHAPES[shapeId].label,
      style: {
        fill: TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 12,
      },
    });
    label.position.set(
      BUTTON_PADDING + iconWidth + ICON_LABEL_GAP,
      (buttonHeight - label.height) / 2,
    );

    this.addChild(this.background, this.icon, label);
    this.hitArea = new Rectangle(0, 0, buttonWidth, buttonHeight);
    this.on("pointerdown", this.onPointerDown);
    this.setSelection(null);
  }

  /** null désactive le bouton : la famille ne suit aucune forme. */
  setSelection(selection: BirthShapeSelection | null): void {
    this.selection = selection;
    this.eventMode = selection ? "static" : "none";
    this.cursor = selection ? "pointer" : "default";
    this.alpha = selection ? 1 : DISABLED_OPACITY;
    this.redraw();
  }

  destroy(): void {
    this.off("pointerdown", this.onPointerDown);
    super.destroy({ children: true });
  }

  private readonly onPointerDown = (event: FederatedPointerEvent): void => {
    event.stopPropagation();
    if (!this.selection) return;
    this.events.emit("birth-shape:select", {
      familyId: this.selection.familyId,
      shapeId: this.shapeId,
    });
  };

  private redraw(): void {
    const active = this.selection?.shapeId === this.shapeId;
    const color = this.selection?.color ?? ICON_PARENT_COLOR_DISABLED;

    this.background.clear();
    this.background
      .roundRect(0, 0, this.buttonWidth, this.buttonHeight, 6)
      .fill(active ? BUTTON_BACKGROUND_ACTIVE : BUTTON_BACKGROUND)
      .stroke({
        width: active ? 2 : 1,
        color: active ? color : BUTTON_BORDER,
      });

    // Miniature de la forme : parents à la couleur de la famille, case à
    // naître en doré.
    const { width, height, parents, birth } = layoutBirthShape(this.shapeId);
    const parentKeys = new Set(parents.map(({ x, y }) => `${x}:${y}`));
    this.icon.clear();
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const isBirth = x === birth.x && y === birth.y;
        this.icon
          .rect(
            x * (ICON_CELL_SIZE + ICON_CELL_GAP),
            y * (ICON_CELL_SIZE + ICON_CELL_GAP),
            ICON_CELL_SIZE,
            ICON_CELL_SIZE,
          )
          .fill(
            isBirth
              ? ICON_BIRTH_COLOR
              : parentKeys.has(`${x}:${y}`)
                ? color
                : ICON_EMPTY_COLOR,
          );
      }
    }
  }
}

/**
 * Choix de la forme de naissance de la famille sélectionnée : un bouton par
 * forme disponible, désactivés pour une famille qui n'en suit aucune.
 */
export class BirthShapeSelectorRenderer extends Container {
  private readonly buttons: BirthShapeButtonRenderer[];
  private readonly sectionHeight: number;

  constructor(events: CardEvents, layout: BirthShapeSelectorLayout) {
    super();

    const title = new Text({
      text: "Birth pattern",
      style: {
        fill: TITLE_COLOR,
        fontFamily: "monospace",
        fontSize: 12,
        fontWeight: "bold",
      },
    });

    const columns = Math.max(1, layout.columns);
    const buttonWidth = Math.floor(
      (layout.width - (columns - 1) * layout.gap) / columns,
    );
    this.buttons = BIRTH_SHAPE_IDS.map(
      (shapeId) =>
        new BirthShapeButtonRenderer(
          shapeId,
          events,
          buttonWidth,
          layout.buttonHeight,
        ),
    );
    const buttonsY = title.height + TITLE_GAP;
    for (const [index, button] of this.buttons.entries()) {
      button.position.set(
        (index % columns) * (buttonWidth + layout.gap),
        buttonsY +
          Math.floor(index / columns) * (layout.buttonHeight + layout.gap),
      );
    }
    const rowCount = Math.ceil(this.buttons.length / columns);
    this.sectionHeight =
      buttonsY +
      rowCount * layout.buttonHeight +
      Math.max(0, rowCount - 1) * layout.gap;

    this.addChild(title, ...this.buttons);
  }

  /** Hauteur occupée, indépendante de l'état des boutons. */
  get contentHeight(): number {
    return this.sectionHeight;
  }

  sync(selection: BirthShapeSelection | null): void {
    for (const button of this.buttons) button.setSelection(selection);
  }

  destroy(): void {
    super.destroy({ children: true });
  }
}

function iconExtent(cellCount: number): number {
  return (
    cellCount * ICON_CELL_SIZE + Math.max(0, cellCount - 1) * ICON_CELL_GAP
  );
}
