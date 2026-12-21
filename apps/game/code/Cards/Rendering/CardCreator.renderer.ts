import {
  Container,
  FederatedPointerEvent,
  Graphics,
  Rectangle,
  Text,
} from "pixi.js";
import type { CardEvents, ParentLayoutBounds } from "../Types/CardUi.type";
import { BUTTON_HEIGHT, ButtonRenderer } from "./Button.renderer";
import type {
  CardCreatorCellView,
  CardCreatorViewData,
} from "./utils/presentCardCreator.dto";

const PANEL_WIDTH = 372;
const PANEL_PADDING = 20;
const PANEL_MARGIN = 12;
const CONTENT_WIDTH = PANEL_WIDTH - PANEL_PADDING * 2;
const SECTION_GAP = 14;
const LABEL_GAP = 6;
const BUTTON_GAP = 8;
const FAMILIES_PER_ROW = 3;
// Moins d'essences par ligne : leur nom est long et suivi de leur coût.
const ESSENCES_PER_ROW = 2;
const POWERS_PER_ROW = 3;
const POWER_ACCENT = 0xfacc15;
const GLYPH_STROKE = 0x0f172a;
const GRID_CELL_SIZE = 46;
const GRID_GAP = 6;

const BACKDROP_COLOR = 0x020617;
const BACKDROP_OPACITY = 0.7;
const PANEL_BACKGROUND = 0x111827;
const PANEL_BORDER = 0x374151;
const EMPTY_CELL_COLOR = 0x1e293b;
const EMPTY_CELL_BORDER = 0x334155;
const TEXT_COLOR = 0xf9fafb;
const TEXT_MUTED = 0x9ca3af;
const COST_OVER_COLOR = 0xf87171;
const CREATE_ACCENT = 0x22c55e;

/**
 * Modale du créateur de carte : la famille, l'essence et les pouvoirs des
 * prochaines cellules, la grille de cases et le coût. Purement visuelle : chaque geste part en événement, l'état revient par
 * `sync`.
 */
export class CardCreatorRenderer extends Container {
  private readonly backdrop = new Graphics();
  private readonly panel = new Container();
  private readonly panelBackground = new Graphics();
  private readonly content = new Container();
  private panelHeight = 0;
  private parentBounds: ParentLayoutBounds = { width: 0, height: 0 };

  constructor(private readonly events: CardEvents) {
    super();
    this.label = "cardCreator";
    // Le fond capte les clics : rien ne passe à la carte ni aux autres
    // panneaux tant que la modale est ouverte.
    this.backdrop.eventMode = "static";
    this.panel.addChild(this.panelBackground, this.content);
    this.addChild(this.backdrop, this.panel);
  }

  sync(data: CardCreatorViewData): void {
    for (const child of this.content.removeChildren()) {
      child.destroy({ children: true });
    }

    let y = PANEL_PADDING;
    const title = createText("Create a card", 16, TEXT_COLOR);
    title.position.set(PANEL_PADDING, y);
    this.content.addChild(title);
    y += title.height + SECTION_GAP;

    y = this.addOptions(
      "Family",
      data.families.map(({ id, label, color, active }) => ({
        label,
        color,
        active,
        onPress: () =>
          this.events.emit("card-creator:family", { familyId: id }),
      })),
      "",
      FAMILIES_PER_ROW,
      data.families.length,
      y,
    );
    y = this.addOptions(
      "Essence",
      data.essences.map(({ id, label, color, active, cost }) => ({
        label: cost > 0 ? `${label} +${cost}` : label,
        color,
        active,
        onPress: () =>
          this.events.emit("card-creator:essence", { essenceId: id }),
      })),
      "Pick a family first",
      ESSENCES_PER_ROW,
      data.essenceSlots,
      y,
    );
    y = this.addOptions(
      `Powers (+${data.powerCost} each)`,
      data.powers.map(({ id, label, active }) => ({
        label,
        accentColor: POWER_ACCENT,
        active,
        onPress: () => this.events.emit("card-creator:power", { powerId: id }),
      })),
      data.familySelected ? "No power for this family" : "Pick a family first",
      POWERS_PER_ROW,
      data.powerSlots,
      y,
    );

    y = this.addGrid(data, y);

    const cost = createText(
      `Cost ${data.cost} / ${data.maximumCost}`,
      15,
      data.cost > data.maximumCost ? COST_OVER_COLOR : TEXT_COLOR,
    );
    cost.position.set((PANEL_WIDTH - cost.width) / 2, y);
    this.content.addChild(cost);
    y += cost.height + 4;

    // La ligne d'aide garde sa hauteur : la modale ne saute pas à la fin.
    const hint = createText(data.hint || " ", 11, TEXT_MUTED, false);
    hint.position.set((PANEL_WIDTH - hint.width) / 2, y);
    this.content.addChild(hint);
    y += hint.height + SECTION_GAP;

    const actionWidth = (CONTENT_WIDTH - BUTTON_GAP) / 2;
    const cancel = new ButtonRenderer({
      label: "Cancel",
      width: actionWidth,
      onPress: () => this.events.emit("card-creator:close", undefined),
    });
    cancel.position.set(PANEL_PADDING, y);
    const create = new ButtonRenderer({
      label: "Create",
      width: actionWidth,
      accentColor: CREATE_ACCENT,
      enabled: data.canCreate,
      onPress: () => this.events.emit("card-creator:validate", undefined),
    });
    create.position.set(PANEL_PADDING + actionWidth + BUTTON_GAP, y);
    this.content.addChild(cancel, create);
    y += cancel.height + PANEL_PADDING;

    this.panelHeight = y;
    this.panelBackground
      .clear()
      .roundRect(0, 0, PANEL_WIDTH, this.panelHeight, 12)
      .fill(PANEL_BACKGROUND)
      .stroke({ width: 1, color: PANEL_BORDER });
    // Le panneau est lui aussi une cible : un clic entre deux boutons reste
    // dans la modale.
    this.panel.eventMode = "static";
    this.panel.hitArea = new Rectangle(0, 0, PANEL_WIDTH, this.panelHeight);
    this.layoutPanel();
  }

  layoutWithinParent(bounds: ParentLayoutBounds): void {
    this.parentBounds = {
      width: Math.max(0, bounds.width),
      height: Math.max(0, bounds.height),
    };
    this.backdrop
      .clear()
      .rect(0, 0, this.parentBounds.width, this.parentBounds.height)
      .fill({ color: BACKDROP_COLOR, alpha: BACKDROP_OPACITY });
    this.backdrop.hitArea = new Rectangle(
      0,
      0,
      this.parentBounds.width,
      this.parentBounds.height,
    );
    this.layoutPanel();
  }

  destroy(): void {
    super.destroy({ children: true });
  }

  /**
   * Titre de section puis boutons sur plusieurs lignes ; renvoie le y suivant.
   * La section réserve la place de `slots` boutons, pour que la suite de la
   * modale ne bouge pas quand le nombre d'options change.
   */
  private addOptions(
    title: string,
    options: ReadonlyArray<{
      label: string;
      /** Pastille du bouton, et son contour quand il est actif. */
      color?: number;
      /** Contour du bouton actif, sans pastille. */
      accentColor?: number;
      active: boolean;
      onPress: () => void;
    }>,
    emptyText: string,
    perRow: number,
    slots: number,
    startY: number,
  ): number {
    let y = startY;
    const heading = createText(title, 11, TEXT_MUTED);
    heading.position.set(PANEL_PADDING, y);
    this.content.addChild(heading);
    y += heading.height + LABEL_GAP;

    const rows = Math.max(
      1,
      Math.ceil(Math.max(slots, options.length) / perRow),
    );
    const nextY =
      y + rows * BUTTON_HEIGHT + (rows - 1) * BUTTON_GAP + SECTION_GAP;

    if (options.length === 0) {
      const empty = createText(emptyText, 12, TEXT_MUTED, false);
      empty.position.set(PANEL_PADDING, y + 8);
      this.content.addChild(empty);
      return nextY;
    }

    const width = (CONTENT_WIDTH - BUTTON_GAP * (perRow - 1)) / perRow;
    for (const [index, option] of options.entries()) {
      const button = new ButtonRenderer({
        label: option.label,
        width,
        swatchColor: option.color,
        accentColor: option.active
          ? (option.accentColor ?? option.color)
          : undefined,
        active: option.active,
        onPress: option.onPress,
      });
      button.position.set(
        PANEL_PADDING + (index % perRow) * (width + BUTTON_GAP),
        y + Math.floor(index / perRow) * (BUTTON_HEIGHT + BUTTON_GAP),
      );
      this.content.addChild(button);
    }
    return nextY;
  }

  private addGrid(data: CardCreatorViewData, startY: number): number {
    const side =
      data.gridSize * GRID_CELL_SIZE + (data.gridSize - 1) * GRID_GAP;
    const startX = (PANEL_WIDTH - side) / 2;
    const cells = new Map(
      data.cells.map((cell) => [`${cell.x}:${cell.y}`, cell]),
    );

    for (let y = 0; y < data.gridSize; y++) {
      for (let x = 0; x < data.gridSize; x++) {
        const tile = this.createTile(x, y, cells.get(`${x}:${y}`));
        tile.position.set(
          startX + x * (GRID_CELL_SIZE + GRID_GAP),
          startY + y * (GRID_CELL_SIZE + GRID_GAP),
        );
        this.content.addChild(tile);
      }
    }
    return startY + side + SECTION_GAP;
  }

  private createTile(
    x: number,
    y: number,
    cell: CardCreatorCellView | undefined,
  ): Container {
    const tile = new Container();
    const background = new Graphics()
      .roundRect(0, 0, GRID_CELL_SIZE, GRID_CELL_SIZE, 6)
      .fill(cell?.color ?? EMPTY_CELL_COLOR)
      .stroke({
        width: 1,
        color: cell ? 0xffffff : EMPTY_CELL_BORDER,
        alpha: cell ? 0.35 : 1,
      });
    if (cell?.assigned) {
      // Repère d'une essence assignée : elle peut avoir la couleur de la
      // famille.
      background
        .circle(GRID_CELL_SIZE / 2, GRID_CELL_SIZE / 2, GRID_CELL_SIZE / 6)
        .fill({ color: 0xffffff, alpha: 0.85 });
    }
    tile.addChild(background);
    if (cell?.powerGlyphs) {
      // Une lettre par pouvoir de la cellule, dans le coin de sa case.
      const glyphs = new Text({
        text: cell.powerGlyphs,
        style: {
          fill: POWER_ACCENT,
          fontFamily: "monospace",
          fontSize: 11,
          fontWeight: "bold",
          stroke: { color: GLYPH_STROKE, width: 3 },
        },
      });
      glyphs.position.set(
        GRID_CELL_SIZE - glyphs.width - 3,
        GRID_CELL_SIZE - glyphs.height - 2,
      );
      tile.addChild(glyphs);
    }
    tile.label = `cardCreatorCell:${x}:${y}`;
    tile.eventMode = "static";
    tile.cursor = "pointer";
    tile.hitArea = new Rectangle(0, 0, GRID_CELL_SIZE, GRID_CELL_SIZE);
    tile.on("pointerdown", (event: FederatedPointerEvent) => {
      event.stopPropagation();
      this.events.emit("card-creator:cell", { x, y });
    });
    return tile;
  }

  /** Centre le panneau et le réduit s'il dépasse de l'écran. */
  private layoutPanel(): void {
    if (this.panelHeight === 0) return;
    const scale = Math.min(
      1,
      Math.max(0, this.parentBounds.width - PANEL_MARGIN * 2) / PANEL_WIDTH,
      Math.max(0, this.parentBounds.height - PANEL_MARGIN * 2) /
        this.panelHeight,
    );
    this.panel.scale.set(scale);
    this.panel.position.set(
      (this.parentBounds.width - PANEL_WIDTH * scale) / 2,
      (this.parentBounds.height - this.panelHeight * scale) / 2,
    );
  }
}

function createText(
  text: string,
  fontSize: number,
  fill: number,
  bold = true,
): Text {
  return new Text({
    text,
    style: {
      fill,
      fontFamily: "monospace",
      fontSize,
      fontWeight: bold ? "bold" : "normal",
    },
  });
}
