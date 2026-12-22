import { Container, Graphics, Text } from "pixi.js";

const PADDING_X = 10;
const PADDING_Y = 5;
const BACKGROUND_COLOR = 0x1f2937;
const BORDER_COLOR = 0xef4444;
const TEXT_COLOR = 0xf9fafb;

/** Bandeau qui dit au joueur pourquoi sa carte n'a pas été jouée. */
export class PlayNoticeRenderer extends Container {
  private readonly background = new Graphics();
  private readonly message = new Text({
    text: "",
    style: { fill: TEXT_COLOR, fontFamily: "monospace", fontSize: 12 },
  });

  constructor() {
    super();
    this.label = "cardPlayNotice";
    this.visible = false;
    // Un bandeau d'information ne doit pas intercepter les clics sur la carte.
    this.eventMode = "none";
    this.message.position.set(PADDING_X, PADDING_Y);
    this.addChild(this.background, this.message);
  }

  /** Affiche le message, ou masque le bandeau avec `null`. */
  show(text: string | null): void {
    this.visible = text !== null;
    if (text === null || text === this.message.text) return;
    this.message.text = text;
    this.background
      .clear()
      .roundRect(
        0,
        0,
        this.message.width + PADDING_X * 2,
        this.message.height + PADDING_Y * 2,
        6,
      )
      .fill({ color: BACKGROUND_COLOR, alpha: 0.92 })
      .stroke({ color: BORDER_COLOR, width: 1 });
  }
}
