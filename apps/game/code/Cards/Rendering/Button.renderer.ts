import {
  Container,
  FederatedPointerEvent,
  Graphics,
  Rectangle,
  Text,
} from "pixi.js";
import type { Message } from "@/client/code/Core/I18n/Message";
import { translate } from "@/client/code/Core/I18n/translate";

const BUTTON_PADDING = 8;
/** Hauteur de tout bouton : une rangée de boutons mesure toujours autant. */
export const BUTTON_HEIGHT = 32;
const SWATCH_SIZE = 12;
const BACKGROUND = 0x1f2937;
const BACKGROUND_HOVER = 0x2b3a4f;
const BACKGROUND_ACTIVE = 0x273548;
const BORDER = 0x374151;
const TEXT_COLOR = 0xf9fafb;
const DISABLED_OPACITY = 0.4;
const MINIMUM_FONT_SIZE = 8;

export interface ButtonOptions {
  readonly label: Message;
  readonly onPress: () => void;
  /** Largeur imposée ; celle du contenu par défaut. */
  readonly width?: number;
  /** Pastille de couleur affichée avant le libellé. */
  readonly swatchColor?: number;
  /** Couleur du contour quand le bouton est actif ou mis en avant. */
  readonly accentColor?: number;
  readonly active?: boolean;
  readonly enabled?: boolean;
}

/** Bouton texte générique : pastille facultative, état actif et désactivé. */
export class ButtonRenderer extends Container {
  private readonly background = new Graphics();
  private readonly buttonWidth: number;
  private hovered = false;

  constructor(private readonly options: ButtonOptions) {
    super();

    const label = new Text({
      text: translate(options.label),
      style: {
        fill: TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 12,
        fontWeight: "bold",
      },
    });
    const hasSwatch = options.swatchColor !== undefined;
    const swatchWidth = hasSwatch ? SWATCH_SIZE + BUTTON_PADDING : 0;
    if (options.width !== undefined) {
      // Largeur imposée : un libellé trop long rétrécit plutôt que déborder.
      const available = options.width - BUTTON_PADDING * 2 - swatchWidth;
      let fontSize = Number(label.style.fontSize);
      while (label.width > available && fontSize > MINIMUM_FONT_SIZE) {
        fontSize -= 0.5;
        label.style.fontSize = fontSize;
      }
    }
    const contentWidth = swatchWidth + label.width;
    this.buttonWidth = options.width ?? contentWidth + BUTTON_PADDING * 2;
    const contentX = Math.max(
      BUTTON_PADDING,
      (this.buttonWidth - contentWidth) / 2,
    );

    this.addChild(this.background);
    if (hasSwatch) {
      const swatch = new Graphics()
        .roundRect(0, 0, SWATCH_SIZE, SWATCH_SIZE, 3)
        .fill(options.swatchColor);
      swatch.position.set(contentX, (BUTTON_HEIGHT - SWATCH_SIZE) / 2);
      this.addChild(swatch);
    }
    label.position.set(
      contentX + swatchWidth,
      (BUTTON_HEIGHT - label.height) / 2,
    );
    this.addChild(label);
    this.redraw();

    const enabled = options.enabled ?? true;
    this.alpha = enabled ? 1 : DISABLED_OPACITY;
    // Désactivé, le bouton reste une cible : le clic ne traverse pas.
    this.eventMode = "static";
    this.cursor = enabled ? "pointer" : "default";
    this.hitArea = new Rectangle(0, 0, this.buttonWidth, BUTTON_HEIGHT);
    this.on("pointerdown", this.onPointerDown);
    this.on("pointerover", this.onPointerOver);
    this.on("pointerout", this.onPointerOut);
  }

  get width(): number {
    return this.buttonWidth;
  }

  get height(): number {
    return BUTTON_HEIGHT;
  }

  destroy(): void {
    this.off("pointerdown", this.onPointerDown);
    this.off("pointerover", this.onPointerOver);
    this.off("pointerout", this.onPointerOut);
    super.destroy({ children: true });
  }

  private readonly onPointerDown = (event: FederatedPointerEvent): void => {
    event.stopPropagation();
    if (this.options.enabled ?? true) this.options.onPress();
  };

  private readonly onPointerOver = (): void => {
    this.hovered = true;
    this.redraw();
  };

  private readonly onPointerOut = (): void => {
    this.hovered = false;
    this.redraw();
  };

  private redraw(): void {
    const { active = false, enabled = true, accentColor } = this.options;
    this.background
      .clear()
      .roundRect(0, 0, this.buttonWidth, BUTTON_HEIGHT, 6)
      .fill(
        active
          ? BACKGROUND_ACTIVE
          : this.hovered && enabled
            ? BACKGROUND_HOVER
            : BACKGROUND,
      )
      .stroke({
        width: active ? 2 : 1,
        color:
          active || accentColor !== undefined
            ? (accentColor ?? TEXT_COLOR)
            : BORDER,
      });
  }
}
