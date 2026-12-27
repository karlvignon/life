import type { ParentLayoutBounds } from "../../Core/Rendering/Layout";
import {
  Container,
  FederatedPointerEvent,
  FederatedWheelEvent,
  Graphics,
  Polygon,
  Rectangle,
  Text,
} from "pixi.js";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import {
  offsetsExtent,
  type MapDisplay,
} from "@/client/code/Core/Display/MapDisplay";
import type { CardEvents } from "@/client/code/Cards/Types/CardUi.type";
import { message, type Message } from "@/client/code/Core/I18n/Message";
import { translate } from "@/client/code/Core/I18n/translate";
import { BUTTON_HEIGHT, ButtonRenderer } from "./Button.renderer";
import type {
  BrushBudget,
  CardCreatorCellView,
  CardCreatorPowerOption,
  CardCreatorViewData,
} from "@/client/code/Cards/Utilities/presentCardCreator";

const PANEL_PADDING = 20;
const PANEL_MARGIN = 12;
/** Colonne de gauche : famille, essence, grille, coût et actions. */
const CONTENT_WIDTH = 332;
const CONTENT_CENTER_X = PANEL_PADDING + CONTENT_WIDTH / 2;
/** Colonne de droite : la liste des pouvoirs, qui défile. */
const COLUMN_GAP = 24;
const POWERS_X = PANEL_PADDING + CONTENT_WIDTH + COLUMN_GAP;
const POWERS_WIDTH = 250;
const PANEL_WIDTH = POWERS_X + POWERS_WIDTH + PANEL_PADDING;
const POWER_ROW_GAP = 6;
const POWER_ROW_PADDING = 8;
const POWER_GLYPH_SIZE = 22;
/** Marge intérieure de la liste : le contour des lignes n'est pas rogné. */
const POWER_LIST_INSET = 2;
const SCROLLBAR_WIDTH = 4;
/** Place laissée à droite des lignes pour la barre de défilement. */
const SCROLLBAR_GUTTER = SCROLLBAR_WIDTH + 6;
/** Pixels défilés par cran de molette, au plus. */
const WHEEL_STEP_LIMIT = 60;
const SECTION_GAP = 14;
const LABEL_GAP = 6;
const BUTTON_GAP = 8;
const FAMILIES_PER_ROW = 3;
// Moins d'essences par ligne : leur nom est long et suivi de leur coût.
const ESSENCES_PER_ROW = 2;
const POWER_ACCENT = 0xfacc15;
const GLYPH_STROKE = 0x0f172a;
const GRID_CELL_SIZE = 46;
const GRID_GAP = 6;

const BACKDROP_COLOR = 0x020617;
const BACKDROP_OPACITY = 0.7;
const PANEL_BACKGROUND = 0x111827;
const PANEL_BORDER = 0x374151;
const POWER_ROW_BACKGROUND = 0x1f2937;
const POWER_ROW_ACTIVE = 0x273548;
const SCROLLBAR_TRACK = 0x1f2937;
const SCROLLBAR_THUMB = 0x4b5563;
const EMPTY_CELL_COLOR = 0x1e293b;
const EMPTY_CELL_BORDER = 0x334155;
const TEXT_COLOR = 0xf9fafb;
const TEXT_MUTED = 0x9ca3af;
const COST_OVER_COLOR = 0xf87171;
const CREATE_ACCENT = 0x22c55e;
/** Pastille du prix de la prochaine cellule, selon le budget qui reste. */
const BRUSH_BUDGET_COLORS: Readonly<Record<BrushBudget, number>> = {
  within: 0x16a34a,
  tight: 0xfacc15,
  over: 0xdc2626,
};
const BRUSH_COST_RADIUS = BUTTON_HEIGHT / 2;
const TITLE_MINIMUM_FONT_SIZE = 11;
const SAVE_ROW_PADDING = 10;
const SWITCH_WIDTH = 36;
const SWITCH_HEIGHT = 20;

/**
 * Modale du créateur de carte. À gauche : la famille et l'essence des
 * prochaines cellules, la grille de cases, le coût, l'interrupteur « Save »
 * et les actions. À droite : les pouvoirs de la famille choisie, dans une
 * liste qui défile à la molette.
 * Purement visuelle : chaque geste part en événement, l'état revient par
 * `sync`.
 */
export class CardCreatorRenderer extends Container {
  private readonly backdrop = new Graphics();
  private readonly panel = new Container();
  private readonly panelBackground = new Graphics();
  private readonly content = new Container();
  private panelHeight = 0;
  private parentBounds: ParentLayoutBounds = { width: 0, height: 0 };
  /** Liste des pouvoirs : elle défile sous son masque, dans sa fenêtre. */
  private powerList: Container | null = null;
  private powerScrollbar: Graphics | null = null;
  private powerViewport = { y: 0, height: 0 };
  private powerContentHeight = 0;
  /** Défilement gardé d'une mise à jour à l'autre, tant que la liste est la même. */
  private powerScroll = 0;
  private powerListKey = "";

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
    const title = createText(translate(data.title), 16, TEXT_COLOR);
    title.position.set(PANEL_PADDING, y);
    this.content.addChild(title);
    if (data.note) {
      // Sur la ligne du titre, à droite : la modale garde sa hauteur.
      const note = createText(translate(data.note), 11, TEXT_MUTED, false);
      const room = PANEL_WIDTH - PANEL_PADDING * 2 - note.width - COLUMN_GAP;
      shrinkToWidth(title, room, TITLE_MINIMUM_FONT_SIZE);
      note.position.set(
        PANEL_WIDTH - PANEL_PADDING - note.width,
        y + (title.height - note.height) / 2,
      );
      this.content.addChild(note);
    }
    y += title.height + SECTION_GAP;
    // La colonne des pouvoirs occupe toute la hauteur, sous le titre.
    const powersTop = y;

    y = this.addOptions(
      message("cards:creator.family.heading"),
      data.families.map(({ id, label, color, active }) => ({
        label,
        color,
        active,
        onPress: () =>
          this.events.emit("card-creator:family", { familyId: id }),
      })),
      null,
      FAMILIES_PER_ROW,
      data.families.length,
      y,
    );
    y = this.addOptions(
      message("cards:creator.essence.heading"),
      data.essences.map(({ id, label, color, active, cost }) => ({
        label:
          cost > 0
            ? message("cards:creator.essence.paid", { label, cost })
            : label,
        color,
        active,
        onPress: () =>
          this.events.emit("card-creator:essence", { essenceId: id }),
      })),
      message("cards:creator.essence.none"),
      ESSENCES_PER_ROW,
      data.essenceSlots,
      y,
    );
    y = this.addGrid(data, y);

    const cost = createText(
      translate(
        message("cards:creator.cost", {
          cost: data.cost,
          maximum: data.maximumCost,
        }),
      ),
      15,
      data.cost > data.maximumCost ? COST_OVER_COLOR : TEXT_COLOR,
    );
    cost.position.set(CONTENT_CENTER_X - cost.width / 2, y);
    this.content.addChild(cost);
    y += cost.height + 4;

    // La ligne d'aide garde sa hauteur : la modale ne saute pas à la fin.
    const hint = createText(
      data.hint ? translate(data.hint) : " ",
      11,
      TEXT_MUTED,
      false,
    );
    hint.position.set(CONTENT_CENTER_X - hint.width / 2, y);
    this.content.addChild(hint);
    y += hint.height + SECTION_GAP;
    y = this.addSaveToggle(data.saved, y);

    const actionWidth = (CONTENT_WIDTH - BUTTON_GAP) / 2;
    const cancel = new ButtonRenderer({
      label: message("cards:creator.cancel"),
      width: actionWidth,
      onPress: () => this.events.emit("card-creator:close", undefined),
    });
    cancel.position.set(PANEL_PADDING, y);
    const create = new ButtonRenderer({
      label: data.validateLabel,
      width: actionWidth,
      accentColor: CREATE_ACCENT,
      enabled: data.canCreate,
      onPress: () => this.events.emit("card-creator:validate", undefined),
    });
    create.position.set(PANEL_PADDING + actionWidth + BUTTON_GAP, y);
    this.content.addChild(cancel, create);
    this.addBrushCost(data, y + BUTTON_HEIGHT / 2);
    // La liste des pouvoirs s'arrête au-dessus de la pastille.
    const powersBottom = y - BUTTON_GAP;
    y += cancel.height + PANEL_PADDING;

    this.panelHeight = y;
    const divider = new Graphics()
      .moveTo(POWERS_X - COLUMN_GAP / 2, PANEL_PADDING)
      .lineTo(POWERS_X - COLUMN_GAP / 2, y - PANEL_PADDING)
      .stroke({ width: 1, color: PANEL_BORDER });
    this.content.addChild(divider);
    this.addPowerList(data, powersTop, powersBottom);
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
    title: Message,
    options: ReadonlyArray<{
      label: Message;
      /** Pastille du bouton, et son contour quand il est actif. */
      color?: number;
      /** Contour du bouton actif, sans pastille. */
      accentColor?: number;
      active: boolean;
      onPress: () => void;
    }>,
    emptyText: Message | null,
    perRow: number,
    slots: number,
    startY: number,
  ): number {
    let y = startY;
    const heading = createText(translate(title), 11, TEXT_MUTED);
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
      const empty = createText(
        emptyText ? translate(emptyText) : "",
        12,
        TEXT_MUTED,
        false,
      );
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

  /**
   * Interrupteur « Save » : la carte n'est gardée au-delà de la partie que
   * s'il est allumé. Toute la ligne se clique ; renvoie le y suivant.
   */
  private addSaveToggle(saved: boolean, y: number): number {
    const row = new Container();
    row.label = "cardCreatorSave";
    row.position.set(PANEL_PADDING, y);
    const background = new Graphics()
      .roundRect(0, 0, CONTENT_WIDTH, BUTTON_HEIGHT, 6)
      .fill(saved ? POWER_ROW_ACTIVE : POWER_ROW_BACKGROUND)
      .stroke({
        width: saved ? 2 : 1,
        color: saved ? CREATE_ACCENT : PANEL_BORDER,
      });
    const label = createText(
      translate(message("cards:creator.save.label")),
      12,
      saved ? TEXT_COLOR : TEXT_MUTED,
    );
    label.position.set(SAVE_ROW_PADDING, (BUTTON_HEIGHT - label.height) / 2);
    const detail = createText(
      translate(
        message(
          saved ? "cards:creator.save.kept" : "cards:creator.save.gameOnly",
        ),
      ),
      10,
      TEXT_MUTED,
      false,
    );
    detail.position.set(
      label.x + label.width + 8,
      (BUTTON_HEIGHT - detail.height) / 2,
    );
    const trackX = CONTENT_WIDTH - SAVE_ROW_PADDING - SWITCH_WIDTH;
    const trackY = (BUTTON_HEIGHT - SWITCH_HEIGHT) / 2;
    const knobRadius = SWITCH_HEIGHT / 2 - 3;
    const toggle = new Graphics()
      .roundRect(trackX, trackY, SWITCH_WIDTH, SWITCH_HEIGHT, SWITCH_HEIGHT / 2)
      .fill(saved ? CREATE_ACCENT : SCROLLBAR_THUMB)
      .circle(
        saved
          ? trackX + SWITCH_WIDTH - SWITCH_HEIGHT / 2
          : trackX + SWITCH_HEIGHT / 2,
        BUTTON_HEIGHT / 2,
        knobRadius,
      )
      .fill(0xffffff);
    row.addChild(background, label, detail, toggle);
    row.eventMode = "static";
    row.cursor = "pointer";
    row.hitArea = new Rectangle(0, 0, CONTENT_WIDTH, BUTTON_HEIGHT);
    row.on("pointerdown", (event: FederatedPointerEvent) => {
      event.stopPropagation();
      this.events.emit("card-creator:save", undefined);
    });
    this.content.addChild(row);
    return y + BUTTON_HEIGHT + BUTTON_GAP;
  }

  /**
   * Prix de la prochaine cellule, dans un rond en bas à droite de la colonne
   * des pouvoirs, centré sur la ligne des actions.
   */
  private addBrushCost(data: CardCreatorViewData, centerY: number): void {
    const centerX = POWERS_X + POWERS_WIDTH - BRUSH_COST_RADIUS;
    const disc = new Graphics()
      .circle(centerX, centerY, BRUSH_COST_RADIUS)
      .fill(BRUSH_BUDGET_COLORS[data.brushBudget]);
    // Le contour sombre garde le blanc lisible sur la couleur.
    const value = new Text({
      text: String(data.brushCost),
      style: {
        fill: 0xffffff,
        fontFamily: "monospace",
        fontSize: 13,
        fontWeight: "bold",
        stroke: { color: GLYPH_STROKE, width: 3 },
      },
    });
    value.anchor.set(0.5);
    value.position.set(centerX, centerY);
    this.content.addChild(disc, value);
  }

  /**
   * Colonne des pouvoirs, de `top` à `bottom` : un titre puis la liste, qui
   * défile à la molette quand elle dépasse sa fenêtre.
   */
  private addPowerList(
    data: CardCreatorViewData,
    top: number,
    bottom: number,
  ): void {
    const heading = createText(
      translate(
        message("cards:creator.power.heading", { cost: data.powerCost }),
      ),
      11,
      TEXT_MUTED,
    );
    heading.position.set(POWERS_X, top);
    this.content.addChild(heading);

    const viewportY = top + heading.height + LABEL_GAP;
    const viewportHeight = Math.max(0, bottom - viewportY);
    this.powerViewport = { y: viewportY, height: viewportHeight };

    if (data.powers.length === 0) {
      const empty = createText(
        translate(
          message(
            data.familySelected
              ? "cards:creator.power.none"
              : "cards:creator.power.noFamily",
          ),
        ),
        12,
        TEXT_MUTED,
        false,
      );
      empty.position.set(POWERS_X, viewportY + 8);
      this.content.addChild(empty);
      this.powerList = null;
      this.powerScrollbar = null;
      this.powerListKey = "";
      this.powerScroll = 0;
      return;
    }

    // Une autre famille, une autre liste : elle repart du haut.
    const key = data.powers.map(({ id }) => id).join("|");
    if (key !== this.powerListKey) this.powerScroll = 0;
    this.powerListKey = key;

    const viewport = new Container();
    viewport.label = "cardCreatorPowers";
    viewport.position.set(POWERS_X, viewportY);
    // La fenêtre capte la molette, même entre deux lignes.
    viewport.eventMode = "static";
    viewport.hitArea = new Rectangle(0, 0, POWERS_WIDTH, viewportHeight);
    viewport.on("wheel", this.onPowerWheel);

    const mask = new Graphics()
      .rect(0, 0, POWERS_WIDTH, viewportHeight)
      .fill(0xffffff);
    const list = new Container();
    list.mask = mask;
    const rowWidth = POWERS_WIDTH - SCROLLBAR_GUTTER;
    let rowY = POWER_LIST_INSET;
    for (const power of data.powers) {
      const row = this.createPowerRow(power, rowWidth);
      row.position.set(0, rowY);
      list.addChild(row);
      rowY += row.height + POWER_ROW_GAP;
    }
    this.powerContentHeight = rowY - POWER_ROW_GAP + POWER_LIST_INSET;

    const scrollbar = new Graphics();
    scrollbar.position.set(POWERS_WIDTH - SCROLLBAR_WIDTH, 0);
    viewport.addChild(mask, list, scrollbar);
    this.content.addChild(viewport);
    this.powerList = list;
    this.powerScrollbar = scrollbar;
    this.applyPowerScroll();
  }

  /** Ligne de pouvoir : lettre, nom et effet. Un clic l'active ou la retire. */
  private createPowerRow(
    power: CardCreatorPowerOption,
    width: number,
  ): Container {
    const row = new Container();
    row.label = `cardCreatorPower:${power.id}`;

    const textX = POWER_ROW_PADDING + POWER_GLYPH_SIZE + POWER_ROW_PADDING;
    const textWidth = width - textX - POWER_ROW_PADDING;
    const label = createText(translate(power.label), 12, TEXT_COLOR);
    label.position.set(textX, POWER_ROW_PADDING);
    const rules = new Text({
      text: translate(power.rulesText),
      style: {
        fill: TEXT_MUTED,
        fontFamily: "monospace",
        fontSize: 10,
        lineHeight: 13,
        wordWrap: true,
        wordWrapWidth: textWidth,
      },
    });
    rules.position.set(textX, label.y + label.height + 3);
    const height = Math.max(
      rules.y + rules.height + POWER_ROW_PADDING,
      POWER_GLYPH_SIZE + POWER_ROW_PADDING * 2,
    );

    const background = new Graphics()
      .roundRect(0, 0, width, height, 6)
      .fill(power.active ? POWER_ROW_ACTIVE : POWER_ROW_BACKGROUND)
      .stroke({
        width: power.active ? 2 : 1,
        color: power.active ? POWER_ACCENT : PANEL_BORDER,
      });
    const badge = new Graphics()
      .roundRect(0, 0, POWER_GLYPH_SIZE, POWER_GLYPH_SIZE, 5)
      .fill(power.active ? POWER_ACCENT : SCROLLBAR_THUMB);
    badge.position.set(POWER_ROW_PADDING, POWER_ROW_PADDING);
    const glyph = createText(
      power.glyph,
      12,
      power.active ? GLYPH_STROKE : TEXT_COLOR,
    );
    glyph.position.set(
      POWER_ROW_PADDING + (POWER_GLYPH_SIZE - glyph.width) / 2,
      POWER_ROW_PADDING + (POWER_GLYPH_SIZE - glyph.height) / 2,
    );
    row.addChild(background, badge, glyph, label, rules);

    row.eventMode = "static";
    row.cursor = "pointer";
    row.hitArea = new Rectangle(0, 0, width, height);
    row.on("pointerdown", (event: FederatedPointerEvent) => {
      event.stopPropagation();
      this.events.emit("card-creator:power", { powerId: power.id });
    });
    return row;
  }

  private readonly onPowerWheel = (event: FederatedWheelEvent): void => {
    event.stopPropagation();
    const step = Math.max(
      -WHEEL_STEP_LIMIT,
      Math.min(WHEEL_STEP_LIMIT, event.deltaY),
    );
    this.powerScroll += step;
    this.applyPowerScroll();
  };

  /** Place la liste selon le défilement, borné, et redessine la barre. */
  private applyPowerScroll(): void {
    const list = this.powerList;
    const scrollbar = this.powerScrollbar;
    if (!list || !scrollbar) return;
    const { height } = this.powerViewport;
    const maxScroll = Math.max(0, this.powerContentHeight - height);
    this.powerScroll = Math.max(0, Math.min(maxScroll, this.powerScroll));
    list.y = -this.powerScroll;

    scrollbar.clear();
    // La barre n'apparaît que si la liste dépasse sa fenêtre.
    if (maxScroll === 0) return;
    const thumbHeight = Math.max(
      24,
      (height * height) / this.powerContentHeight,
    );
    const thumbY = (this.powerScroll / maxScroll) * (height - thumbHeight);
    scrollbar
      .roundRect(0, 0, SCROLLBAR_WIDTH, height, SCROLLBAR_WIDTH / 2)
      .fill(SCROLLBAR_TRACK)
      .roundRect(0, thumbY, SCROLLBAR_WIDTH, thumbHeight, SCROLLBAR_WIDTH / 2)
      .fill(SCROLLBAR_THUMB);
  }

  private addGrid(data: CardCreatorViewData, startY: number): number {
    return data.gridKind === "square"
      ? this.addSquareGrid(data, startY)
      : this.addShapedGrid(data, startY);
  }

  /**
   * Grille de création d'une carte à cases non carrées : chaque case est là
   * où son décalage la mène (`MapDisplay.offsetVector`), comme le motif se
   * posera sur la carte. Une grille hexagonale est donc penchée.
   */
  private addShapedGrid(data: CardCreatorViewData, startY: number): number {
    const offsets: { x: number; y: number }[] = [];
    for (let y = 0; y < data.gridSize; y++) {
      for (let x = 0; x < data.gridSize; x++) offsets.push({ x, y });
    }
    // La plus grande case qui tient dans la colonne, sans dépasser le pas
    // de la grille carrée.
    const unit = offsetsExtent(createMapDisplay(data.gridKind, 1), offsets);
    const display = createMapDisplay(
      data.gridKind,
      Math.min(GRID_CELL_SIZE + GRID_GAP, CONTENT_WIDTH / unit.width),
    );
    const extent = offsetsExtent(display, offsets);
    const originX = CONTENT_CENTER_X - extent.width / 2 - extent.x;
    const originY = startY - extent.y;
    const cells = new Map(
      data.cells.map((cell) => [`${cell.x}:${cell.y}`, cell]),
    );

    for (const offset of offsets) {
      const { x, y } = offset;
      const tile = this.createShapedTile(x, y, cells.get(`${x}:${y}`), display);
      const vector = display.offsetVector(offset);
      tile.position.set(originX + vector.x, originY + vector.y);
      this.content.addChild(tile);
    }
    return startY + extent.height + SECTION_GAP;
  }

  /** Une case de la grille de création, dessinée autour de son centre. */
  private createShapedTile(
    x: number,
    y: number,
    cell: CardCreatorCellView | undefined,
    display: MapDisplay,
  ): Container {
    const tile = new Container();
    const background = new Graphics()
      .poly(display.outline(0, 0, GRID_GAP / 2))
      .fill(cell?.color ?? EMPTY_CELL_COLOR)
      .stroke({
        width: 1,
        color: cell ? 0xffffff : EMPTY_CELL_BORDER,
        alpha: cell ? 0.35 : 1,
      });
    if (cell?.assigned) {
      background
        .circle(0, 0, display.cellSize / 6)
        .fill({ color: 0xffffff, alpha: 0.85 });
    }
    tile.addChild(background);
    if (cell?.powerGlyphs) {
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
      // Sous le centre : les coins d'une case qui n'est pas carrée sont
      // hors de sa forme.
      glyphs.anchor.set(0.5, 0);
      glyphs.position.set(0, 2);
      tile.addChild(glyphs);
    }
    tile.label = `cardCreatorCell:${x}:${y}`;
    tile.eventMode = "static";
    tile.cursor = "pointer";
    tile.hitArea = new Polygon(display.outline(0, 0));
    tile.on("pointerdown", (event: FederatedPointerEvent) => {
      event.stopPropagation();
      this.events.emit("card-creator:cell", { x, y });
    });
    return tile;
  }

  private addSquareGrid(data: CardCreatorViewData, startY: number): number {
    const side =
      data.gridSize * GRID_CELL_SIZE + (data.gridSize - 1) * GRID_GAP;
    const startX = CONTENT_CENTER_X - side / 2;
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

/** Rétrécit un texte trop large, sans descendre sous `minimumSize`. */
function shrinkToWidth(text: Text, width: number, minimumSize: number): void {
  let fontSize = Number(text.style.fontSize);
  while (text.width > width && fontSize > minimumSize) {
    fontSize -= 0.5;
    text.style.fontSize = fontSize;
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
