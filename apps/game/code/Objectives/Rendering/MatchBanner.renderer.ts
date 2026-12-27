import { Container, Graphics, Text } from "pixi.js";
import type { ParentLayoutBounds } from "../../Core/Rendering/Layout";
import { translate } from "@/client/code/Core/I18n/translate";
import type { MatchBannerView } from "@/client/code/Objectives/Types/ObjectivesUi.type";

const PADDING_X = 36;
const PADDING_Y = 18;
const BACKGROUND_COLOR = 0x0b1020;
const TEXT_COLOR = 0xf9fafb;
const SECONDARY_TEXT_COLOR = 0x9ca3af;

/** Bandeau de fin de partie : victoire ou défaite, et l'équipe qui a gagné. */
export class MatchBannerRenderer extends Container {
  private readonly background = new Graphics();
  private readonly title = new Text({
    text: "",
    style: {
      fill: TEXT_COLOR,
      fontFamily: "Arial, sans-serif",
      fontSize: 34,
      fontWeight: "700",
      letterSpacing: 2,
    },
  });
  private readonly subtitle = new Text({
    text: "",
    style: {
      fill: SECONDARY_TEXT_COLOR,
      fontFamily: "monospace",
      fontSize: 13,
    },
  });
  private parentBounds: ParentLayoutBounds = { width: 0, height: 0 };
  /** Ce qui est dessiné : rien n'est refait tant que l'issue ne change pas. */
  private drawn = "";

  constructor() {
    super();
    this.label = "matchBanner";
    this.visible = false;
    // La carte reste consultable sous le bandeau.
    this.eventMode = "none";
    this.addChild(this.background, this.title, this.subtitle);
  }

  /** Affiche l'issue de la partie, ou masque le bandeau avec `null`. */
  show(view: Readonly<MatchBannerView> | null): void {
    this.visible = view !== null;
    if (!view) return;
    const signature = JSON.stringify(view);
    if (signature === this.drawn) return;
    this.drawn = signature;

    this.title.text = translate(view.title);
    this.subtitle.text = translate(view.subtitle);
    const width =
      Math.max(this.title.width, this.subtitle.width) + PADDING_X * 2;
    this.title.position.set((width - this.title.width) / 2, PADDING_Y);
    this.subtitle.position.set(
      (width - this.subtitle.width) / 2,
      this.title.y + this.title.height + 6,
    );
    this.background
      .clear()
      .roundRect(
        0,
        0,
        width,
        this.subtitle.y + this.subtitle.height + PADDING_Y,
        10,
      )
      .fill({ color: BACKGROUND_COLOR, alpha: 0.94 })
      .stroke({ color: view.color, width: 2 });
    this.layoutWithinParent(this.parentBounds);
  }

  /** Centré, dans le tiers haut de l'écran. */
  layoutWithinParent(bounds: ParentLayoutBounds): void {
    this.parentBounds = bounds;
    this.position.set(
      Math.max(0, (bounds.width - this.width) / 2),
      Math.max(0, bounds.height / 3 - this.height / 2),
    );
  }

  destroy(): void {
    super.destroy({ children: true });
  }
}
