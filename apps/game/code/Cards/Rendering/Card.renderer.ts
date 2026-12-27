import {
  Circle,
  Container,
  FederatedPointerEvent,
  Graphics,
  Rectangle,
  Text,
} from "pixi.js";
import type { Card } from "@/shared/content/cards/Card";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import { offsetsExtent } from "@/client/code/Core/Display/MapDisplay";
import {
  transformToCardViewData,
  type CardViewData,
} from "@/client/code/Cards/Utilities/presentCard";
import type { CardEvents } from "@/client/code/Cards/Types/CardUi.type";
import { message } from "@/client/code/Core/I18n/Message";
import { translate } from "@/client/code/Core/I18n/translate";
import type { CardId } from "@/shared/content/cards/CardCatalog.type";

export const CARD_VIEW_WIDTH = 150;
export const CARD_VIEW_HEIGHT = 210;

const CARD_RADIUS = 12;
const FRAME_INSET = 5;
const SHADOW_OFFSET = 4;
const TITLE_CENTER_X = 92;
const TITLE_CENTER_Y = 21;
const TITLE_MAX_WIDTH = 104;
const PREVIEW_X = 13;
const PREVIEW_Y = 42;
const PREVIEW_WIDTH = 124;
const PREVIEW_HEIGHT = 61;
const FAMILY_Y = 108;
const FAMILY_HEIGHT = 17;
const RULES_X = 11;
const RULES_Y = 129;
const RULES_WIDTH = 128;
const RULES_HEIGHT = 47;
const FOOTER_Y = 181;
/** Repères du pied de carte, de part et d'autre de la ligne du motif. */
const MARK_Y = 185;
const MARK_LEFT_X = 17;
const MARK_RIGHT_X = 129;
const MARK_RADIUS = 7.5;
/** Cible d'un repère cliquable : plus large que son dessin. */
const MARK_HIT_RADIUS = 10;

const CARD_BACKGROUND = 0x111827;
const CARD_BACKGROUND_HOVER = 0x172235;
const CARD_INNER_BORDER = 0x293548;
const CARD_BORDER = 0x536176;
const CARD_BORDER_ACTIVE = 0xf7c65c;
const PANEL_BACKGROUND = 0x0a1020;
const RULES_BACKGROUND = 0xe8dfc8;
const TEXT_PRIMARY = 0xf8fafc;
const TEXT_MUTED = 0xaab4c4;
const RULES_TEXT = 0x202735;
const FLAVOR_TEXT = 0x5b6472;
const COST_GEM = 0x2563eb;
const COST_GEM_BORDER = 0xb9dbff;
const MARK_BACKGROUND = 0x202b3d;
const MARK_BORDER = 0x536176;
const DISCARD_COLOR = 0xf87171;

/**
 * Ce qu'une carte en main permet, montré par les repères de son pied. Absent :
 * la carte s'affiche sans repère, hors d'une main.
 */
export interface CardMarks {
  /** Le créateur sait la redessiner : repère « modifier ». */
  readonly editable: boolean;
  /**
   * Vrai pour une carte créée pendant la partie : repère « retirer ». Faux :
   * le joueur est entré avec, un cadenas la dit verrouillée.
   */
  readonly own: boolean;
}

export type CardHoverChanged = (
  cardView: CardRenderer,
  hovered: boolean,
) => void;

/** Carte Pixi purement visuelle, alimentee par un snapshot de presentation. */
export class CardRenderer extends Container {
  private readonly card: Card;
  private data: CardViewData;
  private readonly events: CardEvents;
  private readonly chrome = new Graphics();
  private readonly content = new Container();
  private readonly onHoverChanged?: CardHoverChanged;
  private readonly marks?: CardMarks;
  private active = false;
  private hovered = false;

  constructor(
    events: CardEvents,
    card: Card,
    onHoverChanged?: CardHoverChanged,
    marks?: CardMarks,
  ) {
    super();

    this.marks = marks;
    this.events = events;
    this.card = card;
    this.data = transformToCardViewData(card);
    this.onHoverChanged = onHoverChanged;
    this.label = `card:${this.data.id}`;

    this.addChild(this.chrome, this.content);
    this.rebuildContent();
    this.redrawChrome();

    this.eventMode = "static";
    this.cursor = "pointer";
    this.hitArea = new Rectangle(0, 0, CARD_VIEW_WIDTH, CARD_VIEW_HEIGHT);
    this.on("pointerdown", this.onPointerDown);
    this.on("pointerover", this.onPointerOver);
    this.on("pointerout", this.onPointerOut);
  }

  getCardId(): CardId {
    return this.data.id;
  }

  get width(): number {
    return CARD_VIEW_WIDTH;
  }

  get height(): number {
    return CARD_VIEW_HEIGHT;
  }

  isActive(): boolean {
    return this.active;
  }

  isHovered(): boolean {
    return this.hovered;
  }

  setActive(active: boolean): void {
    if (this.active === active) {
      return;
    }

    this.active = active;
    this.redrawChrome();
  }

  setHovered(hovered: boolean, notify = true): void {
    if (this.hovered === hovered) {
      return;
    }

    this.hovered = hovered;
    this.redrawChrome();
    if (notify) {
      this.onHoverChanged?.(this, hovered);
    }
  }

  destroy(): void {
    this.off("pointerdown", this.onPointerDown);
    this.off("pointerover", this.onPointerOver);
    this.off("pointerout", this.onPointerOut);
    super.destroy({ children: true });
  }

  private readonly onPointerDown = (event: FederatedPointerEvent): void => {
    event.stopPropagation();
    this.events.emit("card:select", { cardId: this.card.id });
  };

  private readonly onPointerOver = (): void => {
    this.setHovered(true);
  };

  private readonly onPointerOut = (): void => {
    this.setHovered(false);
  };

  private rebuildContent(): void {
    for (const child of this.content.removeChildren()) {
      child.destroy({ children: true });
    }
    const { rulesText, flavorText } = this.createRulesText();
    this.content.addChild(
      this.createPatternPreview(),
      this.createTitleText(),
      this.createFamilyText(),
      rulesText,
      flavorText,
      this.createFooter(),
      this.createCostText(),
      ...this.createMarks(),
    );
  }

  /**
   * Repères du pied de carte. À gauche : un cadenas discret sur une carte
   * verrouillée, « retirer » sur une carte créée pendant la partie. À
   * droite : « modifier ». Un clic sur un repère ne choisit pas la carte.
   */
  private createMarks(): Container[] {
    const { marks } = this;
    if (!marks) return [];
    const cardId = this.card.id;
    const left = marks.own
      ? pressableMark("cardDiscard", drawTrash(), () =>
          this.events.emit("card:discard", { cardId }),
        )
      : drawLock();
    left.position.set(MARK_LEFT_X, MARK_Y);
    if (!marks.editable) return [left];
    const edit = pressableMark("cardEdit", drawPencil(), () =>
      this.events.emit("card-creator:edit", { cardId }),
    );
    edit.position.set(MARK_RIGHT_X, MARK_Y);
    return [left, edit];
  }

  private createTitleText(): Text {
    const title = new Text({
      text: translate(this.data.label),
      style: {
        align: "center",
        fill: TEXT_PRIMARY,
        fontFamily: "Arial, sans-serif",
        fontSize: 12,
        fontWeight: "700",
      },
    });
    fitSingleLine(title, TITLE_MAX_WIDTH, 8);
    title.anchor.set(0.5);
    title.position.set(TITLE_CENTER_X, TITLE_CENTER_Y);
    return title;
  }

  private createCostText(): Text {
    const cost = new Text({
      text: String(this.data.staminaCost),
      style: {
        align: "center",
        fill: TEXT_PRIMARY,
        fontFamily: "Arial, sans-serif",
        fontSize: 14,
        fontWeight: "800",
        stroke: { color: 0x0a1020, width: 2 },
      },
    });
    fitSingleLine(cost, 23, 9);
    cost.anchor.set(0.5);
    cost.position.set(19, 20);
    return cost;
  }

  private createFamilyText(): Text {
    const essenceLabel = [
      this.data.familyLabel,
      ...this.data.assignedEssenceNames,
    ]
      .map(translate)
      .join(" · ");
    const family = new Text({
      text: essenceLabel,
      style: {
        align: "center",
        fill: TEXT_PRIMARY,
        fontFamily: "Arial, sans-serif",
        fontSize: 9,
        fontWeight: "700",
        letterSpacing: 0.3,
      },
    });
    fitSingleLine(family, RULES_WIDTH - 8, 7);
    family.anchor.set(0.5);
    family.position.set(CARD_VIEW_WIDTH / 2, FAMILY_Y + FAMILY_HEIGHT / 2);
    return family;
  }

  private createPatternPreview(): Container {
    return this.data.pattern.gridKind === "square"
      ? this.createSquarePatternPreview()
      : this.createShapedPatternPreview();
  }

  /**
   * Motif d'une carte à cases non carrées : chaque case du cadre est dessinée
   * là où son décalage la mène (`MapDisplay.offsetVector`), comme elle se
   * posera sur la carte. Le cadre d'un motif hexagonal est donc penché.
   */
  private createShapedPatternPreview(): Container {
    const preview = new Container();
    const grid = new Graphics();
    const { gridKind, bounds, cells } = this.data.pattern;
    const offsets: { x: number; y: number }[] = [];
    for (let y = 0; y < bounds.height; y++) {
      for (let x = 0; x < bounds.width; x++) offsets.push({ x, y });
    }
    // Taille d'une case : la plus grande qui tient dans le cadre, 14 au plus.
    const unit = offsetsExtent(createMapDisplay(gridKind, 1), offsets);
    const cellSize = Math.max(
      1,
      Math.min(
        14,
        (PREVIEW_WIDTH - 12) / unit.width,
        (PREVIEW_HEIGHT - 12) / unit.height,
      ),
    );
    const display = createMapDisplay(gridKind, cellSize);
    const extent = offsetsExtent(display, offsets);
    const originX = PREVIEW_X + (PREVIEW_WIDTH - extent.width) / 2 - extent.x;
    const originY = PREVIEW_Y + (PREVIEW_HEIGHT - extent.height) / 2 - extent.y;
    const centerOf = (offset: { x: number; y: number }) => {
      const vector = display.offsetVector(offset);
      return { x: originX + vector.x, y: originY + vector.y };
    };
    const cellColors = new Map(
      cells.map(({ x, y, color }) => [`${x}:${y}`, color]),
    );
    const inset = cellSize >= 6 ? 1 : 0;

    for (const offset of offsets) {
      const cellColor = cellColors.get(`${offset.x}:${offset.y}`);
      const isAlive = cellColor !== undefined;
      const center = centerOf(offset);
      grid.poly(display.outline(center.x, center.y, inset)).fill({
        color: cellColor ?? 0x1e293b,
        alpha: isAlive ? 1 : 0.7,
      });
      if (isAlive && cellSize >= 4) {
        grid.stroke({ width: 1, color: 0xffffff, alpha: 0.28 });
      }
    }

    const annotations = this.data.pattern.annotations.map((annotation) => {
      const marker = new Text({
        text: translate(annotation.label),
        style: {
          align: "center",
          fill: 0xf7c65c,
          fontFamily: "Arial, sans-serif",
          fontSize: Math.max(7, Math.min(12, cellSize * 0.7)),
          fontWeight: "800",
          stroke: { color: 0x0a1020, width: 2 },
        },
      });
      marker.anchor.set(0.5);
      const center = centerOf(annotation);
      marker.position.set(center.x, center.y);
      return marker;
    });

    preview.addChild(grid, ...annotations);
    return preview;
  }

  private createSquarePatternPreview(): Container {
    const preview = new Container();
    const grid = new Graphics();
    const { width, height } = this.data.pattern.bounds;
    const gap = width > 12 || height > 8 ? 0 : 2;
    const cellSize = Math.max(
      1,
      Math.min(
        14,
        Math.floor((PREVIEW_WIDTH - 12 - gap * Math.max(0, width - 1)) / width),
        Math.floor(
          (PREVIEW_HEIGHT - 12 - gap * Math.max(0, height - 1)) / height,
        ),
      ),
    );
    const gridWidth = width * cellSize + Math.max(0, width - 1) * gap;
    const gridHeight = height * cellSize + Math.max(0, height - 1) * gap;
    const startX = PREVIEW_X + (PREVIEW_WIDTH - gridWidth) / 2;
    const startY = PREVIEW_Y + (PREVIEW_HEIGHT - gridHeight) / 2;
    const cellColors = new Map(
      this.data.pattern.cells.map(({ x, y, color }) => [`${x}:${y}`, color]),
    );

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const cellColor = cellColors.get(`${x}:${y}`);
        const isAlive = cellColor !== undefined;
        const cellX = startX + x * (cellSize + gap);
        const cellY = startY + y * (cellSize + gap);
        const radius = Math.min(2, cellSize / 4);
        grid.roundRect(cellX, cellY, cellSize, cellSize, radius).fill({
          color: cellColor ?? 0x1e293b,
          alpha: isAlive ? 1 : 0.7,
        });
        if (isAlive && cellSize >= 4) {
          grid.stroke({ width: 1, color: 0xffffff, alpha: 0.28 });
        }
      }
    }

    const annotations = this.data.pattern.annotations.map((annotation) => {
      const marker = new Text({
        text: translate(annotation.label),
        style: {
          align: "center",
          fill: 0xf7c65c,
          fontFamily: "Arial, sans-serif",
          fontSize: Math.max(7, Math.min(12, cellSize * 0.7)),
          fontWeight: "800",
          stroke: { color: 0x0a1020, width: 2 },
        },
      });
      marker.anchor.set(0.5);
      marker.position.set(
        startX + annotation.x * (cellSize + gap) + cellSize / 2,
        startY + annotation.y * (cellSize + gap) + cellSize / 2,
      );
      return marker;
    });

    preview.addChild(grid, ...annotations);
    return preview;
  }

  private createRulesText(): { rulesText: Text; flavorText: Text } {
    const { rulesText: rules, flavorText: flavor } = this.data;
    const hasFlavor = flavor !== null;
    const rulesHeight = hasFlavor ? 29 : RULES_HEIGHT - 8;
    const rulesText = new Text({
      text: rules ? translate(rules) : "—",
      style: {
        align: "center",
        fill: RULES_TEXT,
        fontFamily: "Arial, sans-serif",
        fontSize: 9,
        fontWeight: "600",
        lineHeight: 11,
        wordWrap: true,
        wordWrapWidth: RULES_WIDTH - 12,
      },
    });
    fitTextBox(rulesText, RULES_WIDTH - 12, rulesHeight, 6.5);
    rulesText.anchor.set(0.5, 0);
    rulesText.position.set(CARD_VIEW_WIDTH / 2, RULES_Y + 4);

    const flavorText = new Text({
      text: flavor ? translate(flavor) : "",
      style: {
        align: "center",
        fill: FLAVOR_TEXT,
        fontFamily: "Georgia, serif",
        fontSize: 7.5,
        fontStyle: "italic",
        lineHeight: 9,
        wordWrap: true,
        wordWrapWidth: RULES_WIDTH - 14,
      },
    });
    fitTextBox(flavorText, RULES_WIDTH - 14, 12, 6);
    flavorText.anchor.set(0.5, 0);
    flavorText.position.set(CARD_VIEW_WIDTH / 2, RULES_Y + 34);
    flavorText.visible = hasFlavor;
    return { rulesText, flavorText };
  }

  private createFooter(): Container {
    const footer = new Container();
    const { width, height } = this.data.pattern.bounds;
    const { stats } = this.data;
    const patternText = new Text({
      text: translate(
        message("cards:card.pattern", {
          width,
          height,
          count: this.data.pattern.cellCount,
        }),
      ),
      style: {
        align: "center",
        fill: TEXT_MUTED,
        fontFamily: "monospace",
        fontSize: 7.5,
        fontWeight: "600",
      },
    });
    patternText.anchor.set(0.5, 0);
    patternText.position.set(CARD_VIEW_WIDTH / 2, FOOTER_Y);

    const statsText = new Text({
      text: translate(
        message("cards:card.stats", {
          life: formatNumber(stats.life),
          maximumLife: formatNumber(stats.maximumLife),
          reproducibility: formatNumber(stats.reproducibility),
        }),
      ),
      style: {
        align: "center",
        fill: TEXT_PRIMARY,
        fontFamily: "monospace",
        fontSize: 8,
        fontWeight: "700",
      },
    });
    fitSingleLine(statsText, CARD_VIEW_WIDTH - 18, 6.5);
    statsText.anchor.set(0.5, 0);
    statsText.position.set(CARD_VIEW_WIDTH / 2, FOOTER_Y + 13);
    footer.addChild(patternText, statsText);
    return footer;
  }

  private redrawChrome(): void {
    const borderColor = this.active
      ? CARD_BORDER_ACTIVE
      : this.hovered
        ? this.data.essence.color
        : CARD_BORDER;
    const borderWidth = this.active || this.hovered ? 3 : 2;

    this.chrome.clear();
    this.chrome
      .roundRect(
        SHADOW_OFFSET,
        SHADOW_OFFSET + 1,
        CARD_VIEW_WIDTH - SHADOW_OFFSET,
        CARD_VIEW_HEIGHT - SHADOW_OFFSET,
        CARD_RADIUS,
      )
      .fill({ color: 0x000000, alpha: this.hovered ? 0.55 : 0.38 })
      .roundRect(
        0,
        0,
        CARD_VIEW_WIDTH - SHADOW_OFFSET,
        CARD_VIEW_HEIGHT - 5,
        CARD_RADIUS,
      )
      .fill(this.hovered ? CARD_BACKGROUND_HOVER : CARD_BACKGROUND)
      .stroke({ width: borderWidth, color: borderColor })
      .roundRect(
        FRAME_INSET,
        FRAME_INSET,
        CARD_VIEW_WIDTH - FRAME_INSET * 2 - SHADOW_OFFSET,
        CARD_VIEW_HEIGHT - FRAME_INSET * 2 - 5,
        CARD_RADIUS - 4,
      )
      .stroke({ width: 1, color: CARD_INNER_BORDER })
      .roundRect(32, 8, 108, 27, 7)
      .fill({ color: 0x202b3d, alpha: 0.98 })
      .stroke({ width: 1, color: this.data.essence.color, alpha: 0.55 })
      .roundRect(PREVIEW_X, PREVIEW_Y, PREVIEW_WIDTH, PREVIEW_HEIGHT, 7)
      .fill(PANEL_BACKGROUND)
      .stroke({ width: 1, color: CARD_INNER_BORDER })
      .roundRect(RULES_X, FAMILY_Y, RULES_WIDTH, FAMILY_HEIGHT, 5)
      .fill({ color: this.data.essence.color, alpha: 0.78 })
      .roundRect(RULES_X, RULES_Y, RULES_WIDTH, RULES_HEIGHT, 6)
      .fill(RULES_BACKGROUND)
      .stroke({ width: 1, color: 0xc9b98f })
      .circle(19, 20, 16)
      .fill(COST_GEM)
      .stroke({ width: 2, color: COST_GEM_BORDER });
  }
}

/** Un repère qui se clique : son dessin sur une pastille. */
function pressableMark(
  label: string,
  icon: Graphics,
  onPress: () => void,
): Container {
  const mark = new Container();
  mark.label = label;
  const disc = new Graphics()
    .circle(0, 0, MARK_RADIUS)
    .fill(MARK_BACKGROUND)
    .stroke({ width: 1, color: MARK_BORDER });
  mark.addChild(disc, icon);
  mark.eventMode = "static";
  mark.cursor = "pointer";
  mark.hitArea = new Circle(0, 0, MARK_HIT_RADIUS);
  mark.on("pointerdown", (event: FederatedPointerEvent) => {
    // La carte sous le repère n'est pas choisie.
    event.stopPropagation();
    onPress();
  });
  return mark;
}

/** Crayon penché, la pointe en bas à gauche. */
function drawPencil(): Graphics {
  const pencil = new Graphics()
    .rect(-1.4, -4.6, 2.8, 6)
    .fill(TEXT_PRIMARY)
    .poly([-1.4, 2.2, 1.4, 2.2, 0, 4.8])
    .fill(TEXT_PRIMARY)
    .rect(-1.4, -6.4, 2.8, 1.1)
    .fill(TEXT_MUTED);
  pencil.rotation = Math.PI / 4;
  return pencil;
}

function drawTrash(): Graphics {
  return new Graphics()
    .moveTo(-4, -2.8)
    .lineTo(4, -2.8)
    .moveTo(-1.4, -2.8)
    .lineTo(-1.4, -4.4)
    .lineTo(1.4, -4.4)
    .lineTo(1.4, -2.8)
    .moveTo(-2.9, -2.8)
    .lineTo(-2.3, 4.4)
    .lineTo(2.3, 4.4)
    .lineTo(2.9, -2.8)
    .moveTo(0, -0.8)
    .lineTo(0, 2.6)
    .stroke({ width: 1.1, color: DISCARD_COLOR, cap: "round", join: "round" });
}

/** Cadenas sans pastille ni clic : il dit seulement que la carte reste. */
function drawLock(): Graphics {
  const lock = new Graphics()
    .moveTo(-2.4, -0.6)
    .lineTo(-2.4, -2.6)
    .arc(0, -2.6, 2.4, Math.PI, 0)
    .lineTo(2.4, -0.6)
    .stroke({ width: 1.2, color: TEXT_MUTED })
    .roundRect(-3.8, -0.6, 7.6, 5.6, 1.4)
    .fill(TEXT_MUTED);
  lock.label = "cardLock";
  lock.alpha = 0.6;
  return lock;
}

function fitSingleLine(
  text: Text,
  maxWidth: number,
  minimumSize: number,
): void {
  let fontSize = numericFontSize(text);
  while (text.width > maxWidth && fontSize > minimumSize) {
    fontSize = Math.max(minimumSize, fontSize - 0.5);
    text.style.fontSize = fontSize;
  }
}

function fitTextBox(
  text: Text,
  maxWidth: number,
  maxHeight: number,
  minimumSize: number,
): void {
  let fontSize = numericFontSize(text);
  while (
    (text.width > maxWidth || text.height > maxHeight) &&
    fontSize > minimumSize
  ) {
    fontSize = Math.max(minimumSize, fontSize - 0.5);
    text.style.fontSize = fontSize;
    text.style.lineHeight = fontSize + 1.5;
  }
}

function numericFontSize(text: Text): number {
  return Number(text.style.fontSize);
}

function formatNumber(value: number): string {
  return Number.isInteger(value)
    ? value.toString()
    : value.toFixed(1).replace(/\.0$/, "");
}
