import { Container, Graphics, Text } from "pixi.js";
import type { Message } from "@/client/code/Core/I18n/Message";
import { translate } from "@/client/code/Core/I18n/translate";

const PADDING_X = 10;
const PADDING_Y = 5;
const BACKGROUND_COLOR = 0x1f2937;
const REFUSAL_BORDER = 0xef4444;
const SUCCESS_BORDER = 0x22c55e;
const TEXT_COLOR = 0xf9fafb;

/**
 * Bandeau qui dit au joueur ce qu'il est advenu de sa carte : pourquoi elle
 * n'a pas été jouée, si elle a été sauvegardée.
 */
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

  private shown = "";

  /**
   * Affiche le message, ou masque le bandeau avec `null`. `success` : une
   * bonne nouvelle, bordée de vert ; un refus sinon.
   */
  show(notice: Message | null, success = false): void {
    this.visible = notice !== null;
    if (notice === null) return;
    const text = translate(notice);
    const shown = `${success}:${text}`;
    if (shown === this.shown) return;
    this.shown = shown;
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
      .stroke({ color: success ? SUCCESS_BORDER : REFUSAL_BORDER, width: 1 });
  }
}
