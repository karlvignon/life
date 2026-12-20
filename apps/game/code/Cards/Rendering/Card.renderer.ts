import {
  Container,
  FederatedPointerEvent,
  Graphics,
  Rectangle,
  Text,
} from "pixi.js";
import type { Card } from "../Model/Card";
import {
  transformToCardViewData,
  type CardViewData,
} from "./utils/presentCard.dto";
import type { CardEvents } from "../Types/CardUi.type";
import type { CardId, EssenceFamilyId } from "../Types/CardUi.type";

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
  private active = false;
  private hovered = false;

  constructor(
    events: CardEvents,
    card: Card,
    onHoverChanged?: CardHoverChanged,
  ) {
    super();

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

  getEssenceId(): EssenceFamilyId {
    return this.data.familyId;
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

  /** Reprend les données de la carte et redessine si elles ont changé. */
  refresh(): void {
    const data = transformToCardViewData(this.card);
    if (JSON.stringify(data) === JSON.stringify(this.data)) return;
    this.data = data;
    this.rebuildContent();
    this.redrawChrome();
  }

  setAvailable(available: boolean): void {
    this.visible = available;
    this.eventMode = available ? "static" : "none";
    if (!available && this.hovered) {
      this.setHovered(false, false);
    }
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
    );
  }

  private createTitleText(): Text {
    const title = new Text({
      text: this.data.label,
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
    const essenceLabel =
      this.data.familyLabel === this.data.essence.name
        ? this.data.familyLabel
        : `${this.data.familyLabel} · ${this.data.essence.name}`;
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
    const livingCells = new Set(
      this.data.pattern.cells.map(({ x, y }) => `${x}:${y}`),
    );

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const isAlive = livingCells.has(`${x}:${y}`);
        const cellX = startX + x * (cellSize + gap);
        const cellY = startY + y * (cellSize + gap);
        const radius = Math.min(2, cellSize / 4);
        grid.roundRect(cellX, cellY, cellSize, cellSize, radius).fill({
          color: isAlive ? this.data.essence.color : 0x1e293b,
          alpha: isAlive ? 1 : 0.7,
        });
        if (isAlive && cellSize >= 4) {
          grid.stroke({ width: 1, color: 0xffffff, alpha: 0.28 });
        }
      }
    }

    const annotations = this.data.pattern.annotations.map((annotation) => {
      const marker = new Text({
        text: annotation.label,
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
    const hasFlavor = this.data.flavorText.length > 0;
    const rulesHeight = hasFlavor ? 29 : RULES_HEIGHT - 8;
    const rulesText = new Text({
      text: this.data.rulesText || "—",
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
      text: this.data.flavorText,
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
    const patternText = new Text({
      text: `${width}×${height}  ·  ${this.data.pattern.cellCount} CELL${this.data.pattern.cellCount === 1 ? "" : "S"}`,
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
      text: `HP ${formatNumber(this.data.stats.life)}/${formatNumber(this.data.stats.maximumLife)}  ·  REP ${formatNumber(this.data.stats.reproducibility)}`,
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
