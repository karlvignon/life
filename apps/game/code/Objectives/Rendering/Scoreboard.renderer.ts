import { Container, Graphics, Text } from "pixi.js";
import type { ParentLayoutBounds } from "../../Core/Rendering/Layout";
import { message } from "@/client/code/Core/I18n/Message";
import { translate } from "@/client/code/Core/I18n/translate";
import type { ScoreboardView } from "@/client/code/Objectives/Types/ObjectivesUi.type";

const PANEL_PADDING = 10;
const PANEL_MARGIN = 16;
const PANEL_BACKGROUND = 0x111827;
const PANEL_BORDER = 0x374151;
const TITLE_COLOR = 0xfacc15;
const TEXT_COLOR = 0xf9fafb;
const SECONDARY_TEXT_COLOR = 0x9ca3af;
const SWATCH_SIZE = 10;
const LINE_HEIGHT = 20;
const POINTS_GAP = 16;

/**
 * Tableau des scores : les points de chaque équipe et l'objectif de la
 * partie. Masqué pour une partie sans objectif.
 */
export class ScoreboardRenderer extends Container {
  private readonly background = new Graphics();
  private readonly lines = new Container();
  private readonly title = new Text({
    text: translate(message("objectives:scoreboard.title")),
    style: {
      fill: TITLE_COLOR,
      fontFamily: "monospace",
      fontSize: 13,
      fontWeight: "bold",
    },
  });
  private readonly goal = new Text({
    text: "",
    style: {
      fill: SECONDARY_TEXT_COLOR,
      fontFamily: "monospace",
      fontSize: 10,
    },
  });
  private parentBounds: ParentLayoutBounds = { width: 0, height: 0 };
  /** Ce qui est dessiné : rien n'est refait tant que le score ne bouge pas. */
  private drawn = "";

  constructor() {
    super();
    this.label = "scoreboard";
    this.visible = false;
    // Un panneau d'information ne doit pas intercepter les clics sur la carte.
    this.eventMode = "none";
    this.addChild(this.background, this.title, this.lines, this.goal);
  }

  /** Montre ces scores, ou masque le tableau avec `null`. */
  sync(view: Readonly<ScoreboardView> | null): void {
    this.visible = view !== null;
    if (!view) return;
    const signature = JSON.stringify(view);
    if (signature === this.drawn) return;
    this.drawn = signature;
    this.draw(view);
    this.layoutWithinParent(this.parentBounds);
  }

  private draw({ lines, goal }: Readonly<ScoreboardView>): void {
    for (const child of this.lines.removeChildren()) {
      child.destroy({ children: true });
    }
    const rows = lines.map((line) => {
      const swatch = new Graphics()
        .roundRect(0, 0, SWATCH_SIZE, SWATCH_SIZE, 2)
        .fill(line.color);
      const label = new Text({
        text: translate(line.label),
        style: { fill: TEXT_COLOR, fontFamily: "monospace", fontSize: 12 },
      });
      const points = new Text({
        text: String(line.points),
        style: {
          fill: TEXT_COLOR,
          fontFamily: "monospace",
          fontSize: 12,
          fontWeight: "bold",
        },
      });
      return { swatch, label, points };
    });
    this.goal.text = translate(
      message("objectives:scoreboard.goal", { count: goal }),
    );

    const labelX = SWATCH_SIZE + 8;
    const contentWidth = Math.max(
      this.title.width,
      this.goal.width,
      ...rows.map(
        ({ label, points }) => labelX + label.width + POINTS_GAP + points.width,
      ),
    );
    this.title.position.set(PANEL_PADDING, PANEL_PADDING);
    this.lines.position.set(
      PANEL_PADDING,
      PANEL_PADDING + this.title.height + 8,
    );
    rows.forEach(({ swatch, label, points }, index) => {
      const y = index * LINE_HEIGHT;
      swatch.position.set(0, y + (label.height - SWATCH_SIZE) / 2);
      label.position.set(labelX, y);
      points.position.set(contentWidth - points.width, y);
      this.lines.addChild(swatch, label, points);
    });
    this.goal.position.set(
      PANEL_PADDING,
      this.lines.y + rows.length * LINE_HEIGHT + 4,
    );

    this.background
      .clear()
      .roundRect(
        0,
        0,
        contentWidth + PANEL_PADDING * 2,
        this.goal.y + this.goal.height + PANEL_PADDING,
        6,
      )
      .fill(PANEL_BACKGROUND)
      .stroke({ width: 1, color: PANEL_BORDER });
  }

  /** À gauche de l'écran, à mi-hauteur : le pendant de la jauge de stamina. */
  layoutWithinParent(bounds: ParentLayoutBounds): void {
    this.parentBounds = bounds;
    this.position.set(
      PANEL_MARGIN,
      Math.max(PANEL_MARGIN, (bounds.height - this.height) / 2),
    );
  }

  destroy(): void {
    super.destroy({ children: true });
  }
}
