import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";
import type { CardId } from "@/shared/content/cards/Card.type";
import { message } from "@/client/code/Core/I18n/Message";
import { translate } from "@/client/code/Core/I18n/translate";
import type { DeckScreenState } from "@/client/code/Deck/Types/DeckScreen.type";
import {
  presentDeck,
  type DeckCardLine,
} from "@/client/code/Deck/Utilities/DeckPresentation";

const BACKDROP = 0x0b1220;
const PANEL_BACKGROUND = 0x111827;
const PANEL_BORDER = 0x374151;
const TEXT = 0xf9fafb;
const MUTED = 0x9ca3af;
const ACCENT = 0x00ff88;
const DISABLED = 0x4b5563;
const BUTTON = 0x1f2937;
const WARNING = 0xfbbf24;
const DANGER = 0xf87171;

const PADDING = 24;
const GAP = 16;
const MARGIN = 8;
/** Cartes côte à côte ; les suivantes passent à la ligne. */
const COLUMNS = 4;
const TILE_WIDTH = 210;
const TILE_HEIGHT = 28;
const TILE_GAP = 6;
const REMOVE_WIDTH = 24;
const BUTTON_WIDTH = 300;
const BUTTON_HEIGHT = 32;
const CONTENT_WIDTH = COLUMNS * TILE_WIDTH + (COLUMNS - 1) * TILE_GAP;
/** Caractères d'un nom de carte qui tiennent sur sa tuile. */
const LABEL_LENGTH = 17;

const font = (fontSize: number, fill: number): TextStyleOptions => ({
  fill,
  fontFamily: "monospace",
  fontSize,
});

export interface DeckScreenOptions {
  /** Le joueur met une carte dans son deck, ou l'en retire. */
  readonly onToggleCard: (cardId: CardId) => void;
  /** Il ne veut plus garder une carte qu'il a créée. */
  readonly onRemoveCard: (cardId: CardId) => void;
  readonly onSave: () => void;
  /** Il revient à la liste des lobbies sans rien garder. */
  readonly onBack: () => void;
}

/**
 * L'écran où le joueur compose son deck parmi les cartes du jeu et celles
 * qu'il a créées. Il ne décide rien : il dessine un état et rapporte un clic.
 */
export class DeckScreen extends Container {
  private readonly backdrop = new Graphics();
  private readonly panel = new Container();
  private screenWidth = 0;
  private screenHeight = 0;

  constructor(private readonly options: DeckScreenOptions) {
    super();
    this.label = "deck-screen";
    this.visible = false;
    // Le fond prend les clics : rien de ce qui est dessous ne les reçoit.
    this.backdrop.eventMode = "static";
    this.addChild(this.backdrop, this.panel);
  }

  show(state: DeckScreenState): void {
    this.visible = true;
    this.render(state);
  }

  hide(): void {
    this.visible = false;
  }

  /** Recentre l'écran dans cette surface. */
  layout(width: number, height: number): void {
    this.screenWidth = width;
    this.screenHeight = height;
    this.backdrop.clear().rect(0, 0, width, height).fill(BACKDROP);
    // Une grande collection sur une petite fenêtre : réduite plutôt que coupée.
    this.panel.scale.set(1);
    this.panel.scale.set(
      Math.min(
        1,
        Math.max(0.1, (width - MARGIN * 2) / this.panel.width),
        Math.max(0.1, (height - MARGIN * 2) / this.panel.height),
      ),
    );
    this.panel.position.set(
      Math.round((width - this.panel.width) / 2),
      Math.round((height - this.panel.height) / 2),
    );
  }

  private render(state: DeckScreenState): void {
    for (const child of this.panel.removeChildren()) {
      child.destroy({ children: true });
    }
    const view = presentDeck(state);
    const content = new Container();

    const heading = new Text({
      text: translate(view.title),
      style: font(22, TEXT),
    });
    const count = new Text({
      text: translate(view.subtitle),
      style: font(14, MUTED),
    });
    count.y = heading.height + 6;
    content.addChild(heading, count);
    let y = count.y + count.height;

    if (state.notice) {
      y = this.drawLine(content, translate(state.notice), y + 6, WARNING);
    }
    if (view.gameTitle !== null && view.ownTitle !== null) {
      y = this.drawCards(content, translate(view.gameTitle), view.gameCards, y);
      y = this.drawCards(content, translate(view.ownTitle), view.ownCards, y);
      if (view.ownCards.length === 0) {
        y = this.drawLine(
          content,
          translate(message("deck:ownCards.empty")),
          y + 6,
          MUTED,
        );
      }
    }
    for (const hint of view.hints) {
      y = this.drawLine(content, translate(hint), y + 6, WARNING);
    }

    y += GAP;
    const save = this.button(
      translate(view.save.label),
      BUTTON_WIDTH,
      view.save.enabled,
      this.options.onSave,
    );
    const back = this.button(
      translate(message("deck:back")),
      BUTTON_WIDTH,
      true,
      this.options.onBack,
    );
    save.y = y;
    back.position.set(BUTTON_WIDTH + GAP, y);
    content.addChild(save, back);
    y += BUTTON_HEIGHT;

    const frame = new Graphics()
      .roundRect(0, 0, CONTENT_WIDTH + PADDING * 2, y + PADDING * 2, 8)
      .fill(PANEL_BACKGROUND)
      .stroke({ color: PANEL_BORDER, width: 1 });
    content.position.set(PADDING, PADDING);
    this.panel.addChild(frame, content);
    this.layout(this.screenWidth, this.screenHeight);
  }

  private drawLine(
    content: Container,
    text: string,
    top: number,
    color: number,
  ): number {
    const line = new Text({ text, style: font(13, color) });
    line.y = top;
    content.addChild(line);
    return line.y + line.height;
  }

  /** Un titre, puis ses cartes rangées en colonnes. */
  private drawCards(
    content: Container,
    title: string,
    cards: ReadonlyArray<DeckCardLine>,
    top: number,
  ): number {
    const heading = new Text({ text: title, style: font(14, ACCENT) });
    heading.y = top + GAP;
    content.addChild(heading);
    const first = heading.y + heading.height + 8;
    cards.forEach((card, index) => {
      const tile = this.tile(card);
      tile.position.set(
        (index % COLUMNS) * (TILE_WIDTH + TILE_GAP),
        first + Math.floor(index / COLUMNS) * (TILE_HEIGHT + TILE_GAP),
      );
      content.addChild(tile);
    });
    const rows = Math.ceil(cards.length / COLUMNS);
    return first + rows * (TILE_HEIGHT + TILE_GAP) - (rows > 0 ? TILE_GAP : 0);
  }

  /** Une carte : sa famille en couleur, son nom, son coût. */
  private tile(card: DeckCardLine): Container {
    const tile = new Container();
    const width = card.removable
      ? TILE_WIDTH - REMOVE_WIDTH - TILE_GAP
      : TILE_WIDTH;
    const body = new Container();
    const color = card.inDeck ? TEXT : card.selectable ? MUTED : DISABLED;
    const fullName = translate(card.label);
    const name =
      fullName.length > LABEL_LENGTH
        ? `${fullName.slice(0, LABEL_LENGTH - 1)}…`
        : fullName;
    const label = new Text({ text: name, style: font(12, color) });
    label.position.set(24, 7);
    const cost = new Text({ text: String(card.cost), style: font(12, color) });
    cost.anchor.set(1, 0);
    cost.position.set(width - 8, 7);
    body.addChild(
      new Graphics()
        .roundRect(0, 0, width, TILE_HEIGHT, 4)
        .fill(BUTTON)
        .stroke({ color: card.inDeck ? ACCENT : PANEL_BORDER, width: 1 }),
      new Graphics().roundRect(8, 9, 10, 10, 2).fill(card.color),
      label,
      cost,
    );
    if (card.selectable) {
      body.eventMode = "static";
      body.cursor = "pointer";
      body.on("pointertap", () => this.options.onToggleCard(card.cardId));
    }
    tile.addChild(body);

    if (card.removable) {
      const remove = new Container();
      const cross = new Text({ text: "×", style: font(14, DANGER) });
      cross.anchor.set(0.5);
      cross.position.set(REMOVE_WIDTH / 2, TILE_HEIGHT / 2);
      remove.addChild(
        new Graphics()
          .roundRect(0, 0, REMOVE_WIDTH, TILE_HEIGHT, 4)
          .fill(BUTTON)
          .stroke({ color: PANEL_BORDER, width: 1 }),
        cross,
      );
      remove.x = width + TILE_GAP;
      remove.eventMode = "static";
      remove.cursor = "pointer";
      remove.on("pointertap", () => this.options.onRemoveCard(card.cardId));
      tile.addChild(remove);
    }
    return tile;
  }

  private button(
    text: string,
    width: number,
    enabled: boolean,
    onPress: () => void,
  ): Container {
    const button = new Container();
    const label = new Text({
      text,
      style: font(13, enabled ? ACCENT : DISABLED),
    });
    label.anchor.set(0.5);
    label.position.set(width / 2, BUTTON_HEIGHT / 2);
    button.addChild(
      new Graphics()
        .roundRect(0, 0, width, BUTTON_HEIGHT, 4)
        .fill(BUTTON)
        .stroke({ color: enabled ? ACCENT : PANEL_BORDER, width: 1 }),
      label,
    );
    if (enabled) {
      button.eventMode = "static";
      button.cursor = "pointer";
      button.on("pointertap", onPress);
    }
    return button;
  }
}
