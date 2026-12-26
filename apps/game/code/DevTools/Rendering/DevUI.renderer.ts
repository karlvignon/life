import { Container, FederatedPointerEvent, Graphics, Text } from "pixi.js";
import type { DevEvents } from "../Types/DevUI.type";
import type { DevUIViewData } from "../Utilities/DevUIViewData";
import { advanceFold, foldAmount } from "./PanelFold";

const PANEL_PADDING = 8;
const PANEL_BACKGROUND = 0x111827;
const PANEL_BORDER = 0x374151;
const TEXT_COLOR = 0x00ff88;
const SECONDARY_TEXT_COLOR = 0xf9fafb;
const TRACK_COLOR = 0x374151;
const DISABLED_COLOR = 0x6b7280;
const PANEL_WIDTH = 224;
const CONTROL_WIDTH = PANEL_WIDTH - PANEL_PADDING * 2;
const CHECKBOX_SIZE = 16;
const LEAVE_BUTTON_HEIGHT = 26;
const HEADER_HEIGHT = 28;

/**
 * Panneau de debug : un en-tête toujours visible, et sous lui un corps qui
 * se déplie et se replie en glissant. Replié, le corps n'est ni dessiné ni
 * cliquable : il ne reste que l'en-tête.
 */

export class DevUIRenderer extends Container {
  private readonly background: Graphics;
  private readonly header = new Container();
  private readonly chevron = new Graphics();
  private readonly headerRule = new Graphics();
  /** Tout ce qui se replie ; découpé par `bodyMask` pendant le pliage. */
  private readonly body = new Container();
  private readonly bodyMask = new Graphics();
  /** Avancement du pliage ; `NaN` tant que rien n'est dessiné. */
  private fold = Number.NaN;
  private readonly statsText: Text;
  private readonly separator = new Graphics();
  private readonly weatherTitle: Text;
  private readonly overrideToggle = new Container();
  private readonly checkbox = new Graphics();
  private readonly checkmark = new Graphics();
  private readonly overrideLabel: Text;
  private readonly windSlider: DevSlider;
  private readonly degreesSlider: DevSlider;
  private readonly gameplaySeparator = new Graphics();
  private readonly gameplayTitle: Text;
  private readonly speedSlider: DevSlider;
  private readonly cardCostToggle = new Container();
  private readonly cardCostCheckbox = new Graphics();
  private readonly cardCostCheckmark = new Graphics();
  private readonly cardCostLabel: Text;
  private readonly reproductibilityMapToggle = new Container();
  private readonly reproductibilityMapCheckbox = new Graphics();
  private readonly reproductibilityMapCheckmark = new Graphics();
  private readonly reproductibilityMapLabel: Text;
  private readonly seedRangeMapToggle = new Container();
  private readonly seedRangeMapCheckbox = new Graphics();
  private readonly seedRangeMapCheckmark = new Graphics();
  private readonly seedRangeMapLabel: Text;
  private readonly teamColorsToggle = new Container();
  private readonly teamColorsCheckbox = new Graphics();
  private readonly teamColorsCheckmark = new Graphics();
  private readonly teamColorsLabel: Text;
  private readonly leaveButton = new Container();
  private readonly leaveLabel: Text;
  private view: DevUIViewData | null = null;

  constructor(private readonly events: DevEvents) {
    super();

    this.background = new Graphics();
    this.statsText = new Text({
      text: "FPS: 0\nRender CPU: 0.00 ms",
      style: {
        fill: TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 14,
      },
    });
    this.weatherTitle = new Text({
      text: "Weather override",
      style: {
        fill: TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 14,
      },
    });
    this.overrideLabel = new Text({
      text: "Enabled",
      style: {
        fill: SECONDARY_TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 13,
      },
    });
    this.windSlider = new DevSlider("Wind", (windStrength) => {
      this.events.emit("weather-override:wind-change", { windStrength });
    });
    this.degreesSlider = new DevSlider("Temperature", (degrees) => {
      this.events.emit("weather-override:degrees-change", { degrees });
    });
    this.gameplayTitle = new Text({
      text: "Gameplay",
      style: {
        fill: TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 14,
      },
    });
    this.speedSlider = new DevSlider("Speed", (normalized) => {
      this.events.emit("speed:change", { normalized });
    });
    this.cardCostLabel = new Text({
      text: "Free cards (no stamina)",
      style: {
        fill: SECONDARY_TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 12,
      },
    });
    this.reproductibilityMapLabel = new Text({
      text: "Reproductibility scores",
      style: {
        fill: SECONDARY_TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 12,
      },
    });
    this.seedRangeMapLabel = new Text({
      text: "Selected team SeedRange",
      style: {
        fill: SECONDARY_TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 12,
      },
    });
    this.teamColorsLabel = new Text({
      text: "Team colors (blue / red)",
      style: {
        fill: SECONDARY_TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 12,
      },
    });

    this.leaveLabel = new Text({
      text: "Leave game",
      style: {
        fill: TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 13,
      },
    });
    this.leaveLabel.anchor.set(0.5);
    this.leaveLabel.position.set(CONTROL_WIDTH / 2, LEAVE_BUTTON_HEIGHT / 2);
    this.leaveButton.addChild(
      new Graphics()
        .roundRect(0, 0, CONTROL_WIDTH, LEAVE_BUTTON_HEIGHT, 4)
        .fill(PANEL_BACKGROUND)
        .stroke({ width: 1, color: TEXT_COLOR }),
      this.leaveLabel,
    );

    const title = new Text({
      text: "Dev tools",
      style: {
        fill: TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 13,
        fontWeight: "bold",
      },
    });
    title.anchor.set(0, 0.5);
    title.position.set(PANEL_PADDING + 16, HEADER_HEIGHT / 2);
    // Pointe à droite replié, vers le bas déplié.
    this.chevron.poly([-3, -5, 4, 0, -3, 5]).fill(TEXT_COLOR);
    this.chevron.position.set(PANEL_PADDING + 5, HEADER_HEIGHT / 2);
    this.header.addChild(this.chevron, title);

    this.statsText.position.set(PANEL_PADDING, PANEL_PADDING);
    this.overrideLabel.position.set(CHECKBOX_SIZE + 7, 0);
    this.overrideToggle.addChild(
      this.checkbox,
      this.checkmark,
      this.overrideLabel,
    );
    this.cardCostLabel.position.set(CHECKBOX_SIZE + 7, 0);
    this.cardCostToggle.addChild(
      this.cardCostCheckbox,
      this.cardCostCheckmark,
      this.cardCostLabel,
    );
    this.reproductibilityMapLabel.position.set(CHECKBOX_SIZE + 7, 0);
    this.reproductibilityMapToggle.addChild(
      this.reproductibilityMapCheckbox,
      this.reproductibilityMapCheckmark,
      this.reproductibilityMapLabel,
    );
    this.seedRangeMapLabel.position.set(CHECKBOX_SIZE + 7, 0);
    this.seedRangeMapToggle.addChild(
      this.seedRangeMapCheckbox,
      this.seedRangeMapCheckmark,
      this.seedRangeMapLabel,
    );
    this.teamColorsLabel.position.set(CHECKBOX_SIZE + 7, 0);
    this.teamColorsToggle.addChild(
      this.teamColorsCheckbox,
      this.teamColorsCheckmark,
      this.teamColorsLabel,
    );
    this.body.position.set(0, HEADER_HEIGHT);
    this.body.mask = this.bodyMask;
    this.addChild(
      this.background,
      this.header,
      this.headerRule,
      this.body,
      this.bodyMask,
    );
    this.body.addChild(
      this.statsText,
      this.separator,
      this.weatherTitle,
      this.overrideToggle,
      this.windSlider,
      this.degreesSlider,
      this.gameplaySeparator,
      this.gameplayTitle,
      this.speedSlider,
      this.cardCostToggle,
      this.reproductibilityMapToggle,
      this.seedRangeMapToggle,
      this.teamColorsToggle,
      this.leaveButton,
    );
    this.position.set(12, 12);
    this.bindEvents();
    this.layout();
    this.drawFold();
  }

  /**
   * Montre cette vue. `dtMs`, le temps écoulé depuis la frame précédente,
   * fait glisser le panneau vers l'état demandé (`view.open`).
   */
  sync(view: DevUIViewData, dtMs: number): void {
    this.view = view;
    this.fold = advanceFold(this.fold, view.open, dtMs);
    // Replié ou en train de l'être, plus rien du corps ne se clique.
    this.body.eventMode = view.open ? "passive" : "none";
    const text = [
      `FPS: ${view.fps}`,
      `Render CPU: ${view.averageRenderTimeMs.toFixed(2)} ms`,
    ].join("\n");

    if (this.statsText.text !== text) {
      this.statsText.text = text;
      this.layout();
    }

    const enabled = view.weatherOverrideEnabled;
    this.drawCheckbox(enabled);
    this.drawCardCostCheckbox(view.cardStaminaCostsDisabled);
    this.drawReproductibilityMapCheckbox(view.reproductibilityMapEnabled);
    this.drawSeedRangeMapCheckbox(view.seedRangeMapEnabled);
    this.drawTeamColorsCheckbox(view.teamColorsEnabled);
    this.speedSlider.setState(
      view.speed.normalized,
      formatSpeed(view.speed.value),
      true,
    );
    this.windSlider.setState(
      view.windStrength.normalized,
      view.windStrength.value.toFixed(1),
      enabled,
    );
    this.degreesSlider.setState(
      view.degrees.normalized,
      `${view.degrees.value.toFixed(1)} °C`,
      enabled,
    );
    this.drawFold();
  }

  destroy(): void {
    this.unbindEvents();
    super.destroy({ children: true });
  }

  private bindEvents(): void {
    this.header.eventMode = "static";
    this.header.cursor = "pointer";
    this.header.hitArea = {
      contains: (x: number, y: number) =>
        x >= 0 && x <= PANEL_WIDTH && y >= 0 && y <= HEADER_HEIGHT,
    };
    this.header.on("pointerdown", this.onTogglePanel);
    this.overrideToggle.eventMode = "static";
    this.overrideToggle.cursor = "pointer";
    this.overrideToggle.hitArea = {
      contains: (x: number, y: number) =>
        x >= 0 && x <= CONTROL_WIDTH && y >= 0 && y <= CHECKBOX_SIZE,
    };
    this.overrideToggle.on("pointerdown", this.onToggleOverride);
    this.cardCostToggle.eventMode = "static";
    this.cardCostToggle.cursor = "pointer";
    this.cardCostToggle.hitArea = {
      contains: (x: number, y: number) =>
        x >= 0 && x <= CONTROL_WIDTH && y >= 0 && y <= CHECKBOX_SIZE,
    };
    this.cardCostToggle.on("pointerdown", this.onToggleCardCost);
    this.reproductibilityMapToggle.eventMode = "static";
    this.reproductibilityMapToggle.cursor = "pointer";
    this.reproductibilityMapToggle.hitArea = {
      contains: (x: number, y: number) =>
        x >= 0 && x <= CONTROL_WIDTH && y >= 0 && y <= CHECKBOX_SIZE,
    };
    this.reproductibilityMapToggle.on(
      "pointerdown",
      this.onToggleReproductibilityMap,
    );
    this.seedRangeMapToggle.eventMode = "static";
    this.seedRangeMapToggle.cursor = "pointer";
    this.seedRangeMapToggle.hitArea = {
      contains: (x: number, y: number) =>
        x >= 0 && x <= CONTROL_WIDTH && y >= 0 && y <= CHECKBOX_SIZE,
    };
    this.seedRangeMapToggle.on("pointerdown", this.onToggleSeedRangeMap);
    this.teamColorsToggle.eventMode = "static";
    this.teamColorsToggle.cursor = "pointer";
    this.teamColorsToggle.hitArea = {
      contains: (x: number, y: number) =>
        x >= 0 && x <= CONTROL_WIDTH && y >= 0 && y <= CHECKBOX_SIZE,
    };
    this.teamColorsToggle.on("pointerdown", this.onToggleTeamColors);
    this.leaveButton.eventMode = "static";
    this.leaveButton.cursor = "pointer";
    this.leaveButton.on("pointerdown", this.onLeaveGame);
  }

  private unbindEvents(): void {
    this.header.off("pointerdown", this.onTogglePanel);
    this.overrideToggle.off("pointerdown", this.onToggleOverride);
    this.cardCostToggle.off("pointerdown", this.onToggleCardCost);
    this.reproductibilityMapToggle.off(
      "pointerdown",
      this.onToggleReproductibilityMap,
    );
    this.seedRangeMapToggle.off("pointerdown", this.onToggleSeedRangeMap);
    this.teamColorsToggle.off("pointerdown", this.onToggleTeamColors);
    this.leaveButton.off("pointerdown", this.onLeaveGame);
  }

  private readonly onTogglePanel = (): void => {
    if (!this.view) {
      return;
    }

    this.events.emit("panel:toggle", { open: !this.view.open });
  };

  private readonly onLeaveGame = (): void => {
    this.events.emit("game:leave", {});
  };

  private readonly onToggleOverride = (): void => {
    if (!this.view) {
      return;
    }

    this.events.emit("weather-override:toggle", {
      enabled: !this.view.weatherOverrideEnabled,
    });
  };

  private readonly onToggleCardCost = (): void => {
    if (!this.view) {
      return;
    }

    this.events.emit("card-stamina-cost:toggle", {
      disabled: !this.view.cardStaminaCostsDisabled,
    });
  };

  private readonly onToggleReproductibilityMap = (): void => {
    if (!this.view) {
      return;
    }

    this.events.emit("reproductibility-map:toggle", {
      enabled: !this.view.reproductibilityMapEnabled,
    });
  };

  private readonly onToggleSeedRangeMap = (): void => {
    if (!this.view) {
      return;
    }

    this.events.emit("seed-range-map:toggle", {
      enabled: !this.view.seedRangeMapEnabled,
    });
  };

  private readonly onToggleTeamColors = (): void => {
    if (!this.view) {
      return;
    }

    this.events.emit("team-colors:toggle", {
      enabled: !this.view.teamColorsEnabled,
    });
  };

  private layout(): void {
    const separatorY = this.statsText.y + this.statsText.height + 8;
    const titleY = separatorY + 8;
    const toggleY = titleY + this.weatherTitle.height + 8;
    const windY = toggleY + CHECKBOX_SIZE + 10;
    const degreesY = windY + this.windSlider.controlHeight + 8;
    const gameplaySeparatorY = degreesY + this.degreesSlider.controlHeight + 8;
    const gameplayTitleY = gameplaySeparatorY + 8;
    const speedY = gameplayTitleY + this.gameplayTitle.height + 8;
    const cardCostY = speedY + this.speedSlider.controlHeight + 8;
    const reproductibilityMapY = cardCostY + CHECKBOX_SIZE + 8;
    const seedRangeMapY = reproductibilityMapY + CHECKBOX_SIZE + 8;
    const teamColorsY = seedRangeMapY + CHECKBOX_SIZE + 8;

    this.separator.clear();
    this.separator
      .rect(PANEL_PADDING, separatorY, CONTROL_WIDTH, 1)
      .fill(PANEL_BORDER);
    this.weatherTitle.position.set(PANEL_PADDING, titleY);
    this.overrideToggle.position.set(PANEL_PADDING, toggleY);
    this.windSlider.position.set(PANEL_PADDING, windY);
    this.degreesSlider.position.set(PANEL_PADDING, degreesY);
    this.gameplaySeparator.clear();
    this.gameplaySeparator
      .rect(PANEL_PADDING, gameplaySeparatorY, CONTROL_WIDTH, 1)
      .fill(PANEL_BORDER);
    this.gameplayTitle.position.set(PANEL_PADDING, gameplayTitleY);
    this.speedSlider.position.set(PANEL_PADDING, speedY);
    this.cardCostToggle.position.set(PANEL_PADDING, cardCostY);
    this.reproductibilityMapToggle.position.set(
      PANEL_PADDING,
      reproductibilityMapY,
    );
    this.seedRangeMapToggle.position.set(PANEL_PADDING, seedRangeMapY);
    this.teamColorsToggle.position.set(PANEL_PADDING, teamColorsY);
    this.leaveButton.position.set(
      PANEL_PADDING,
      teamColorsY + CHECKBOX_SIZE + 12,
    );
  }

  private drawCheckbox(enabled: boolean): void {
    drawCheckbox(this.checkbox, this.checkmark, enabled);
  }

  private drawCardCostCheckbox(enabled: boolean): void {
    drawCheckbox(this.cardCostCheckbox, this.cardCostCheckmark, enabled);
  }

  private drawReproductibilityMapCheckbox(enabled: boolean): void {
    drawCheckbox(
      this.reproductibilityMapCheckbox,
      this.reproductibilityMapCheckmark,
      enabled,
    );
  }

  private drawTeamColorsCheckbox(enabled: boolean): void {
    drawCheckbox(this.teamColorsCheckbox, this.teamColorsCheckmark, enabled);
  }

  private drawSeedRangeMapCheckbox(enabled: boolean): void {
    drawCheckbox(
      this.seedRangeMapCheckbox,
      this.seedRangeMapCheckmark,
      enabled,
    );
  }

  /**
   * Dessine le panneau à son pliage du moment : le cadre suit la hauteur
   * dépliée, le corps s'efface en se repliant, la flèche tourne.
   */
  private drawFold(): void {
    const amount = Number.isFinite(this.fold) ? foldAmount(this.fold) : 1;
    const bodyHeight = this.leaveButton.y + LEAVE_BUTTON_HEIGHT + PANEL_PADDING;
    const shown = bodyHeight * amount;

    this.body.visible = amount > 0;
    this.body.alpha = amount;
    this.bodyMask.clear();
    if (shown > 0) {
      this.bodyMask.rect(0, HEADER_HEIGHT, PANEL_WIDTH, shown).fill(0xffffff);
    }
    this.chevron.rotation = (amount * Math.PI) / 2;
    this.headerRule.clear();
    if (amount > 0) {
      this.headerRule
        .rect(PANEL_PADDING, HEADER_HEIGHT, CONTROL_WIDTH, 1)
        .fill({ color: PANEL_BORDER, alpha: amount });
    }

    this.background.clear();
    this.background
      .roundRect(0, 0, PANEL_WIDTH, HEADER_HEIGHT + shown, 6)
      .fill(PANEL_BACKGROUND)
      .stroke({ width: 1, color: PANEL_BORDER });
  }
}

function formatSpeed(speed: number): string {
  return speed <= 0 ? "Paused" : `${speed.toFixed(1)} gen/s`;
}

function drawCheckbox(
  checkbox: Graphics,
  checkmark: Graphics,
  enabled: boolean,
): void {
  checkbox.clear();
  checkbox
    .roundRect(0, 0, CHECKBOX_SIZE, CHECKBOX_SIZE, 3)
    .fill(enabled ? TEXT_COLOR : PANEL_BACKGROUND)
    .stroke({ width: 1, color: enabled ? TEXT_COLOR : DISABLED_COLOR });

  checkmark.clear();
  if (enabled) {
    checkmark
      .moveTo(4, 8)
      .lineTo(7, 11)
      .lineTo(12, 5)
      .stroke({ width: 2, color: PANEL_BACKGROUND });
  }
}

class DevSlider extends Container {
  readonly controlHeight = 42;

  private readonly labelText: Text;
  private readonly valueText: Text;
  private readonly sliderArea = new Container();
  private readonly trackBackground = new Graphics();
  private readonly trackFill = new Graphics();
  private readonly thumb = new Graphics();
  private dragging = false;
  private enabled = false;

  constructor(
    label: string,
    private readonly onChange: (normalized: number) => void,
  ) {
    super();

    this.labelText = new Text({
      text: label,
      style: {
        fill: SECONDARY_TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 12,
      },
    });
    this.valueText = new Text({
      text: "",
      style: {
        fill: SECONDARY_TEXT_COLOR,
        fontFamily: "monospace",
        fontSize: 12,
      },
    });
    this.valueText.anchor.set(1, 0);
    this.valueText.position.set(CONTROL_WIDTH, 0);
    this.sliderArea.position.set(0, 18);
    this.sliderArea.addChild(this.trackBackground, this.trackFill, this.thumb);
    this.addChild(this.labelText, this.valueText, this.sliderArea);
    this.bindEvents();
  }

  setState(normalized: number, value: string, enabled: boolean): void {
    this.enabled = enabled;
    this.valueText.text = value;
    this.sliderArea.eventMode = enabled ? "static" : "none";
    this.sliderArea.cursor = enabled ? "pointer" : "default";
    this.alpha = enabled ? 1 : 0.45;
    this.draw(normalized);
  }

  destroy(): void {
    this.unbindEvents();
    super.destroy({ children: true });
  }

  private bindEvents(): void {
    this.sliderArea.hitArea = {
      contains: (x: number, y: number) =>
        x >= 0 && x <= CONTROL_WIDTH && y >= 0 && y <= 24,
    };
    this.sliderArea.on("pointerdown", this.onPointerDown);
    this.sliderArea.on("pointermove", this.onPointerMove);
    this.sliderArea.on("pointerup", this.onPointerUp);
    this.sliderArea.on("pointerupoutside", this.onPointerUp);
  }

  private unbindEvents(): void {
    this.sliderArea.off("pointerdown", this.onPointerDown);
    this.sliderArea.off("pointermove", this.onPointerMove);
    this.sliderArea.off("pointerup", this.onPointerUp);
    this.sliderArea.off("pointerupoutside", this.onPointerUp);
  }

  private readonly onPointerDown = (event: FederatedPointerEvent): void => {
    if (!this.enabled) {
      return;
    }

    this.dragging = true;
    this.updateFromPointer(event);
  };

  private readonly onPointerMove = (event: FederatedPointerEvent): void => {
    if (this.dragging) {
      this.updateFromPointer(event);
    }
  };

  private readonly onPointerUp = (): void => {
    this.dragging = false;
  };

  private updateFromPointer(event: FederatedPointerEvent): void {
    const localX = event.getLocalPosition(this.sliderArea).x;
    this.onChange(Math.min(1, Math.max(0, localX / CONTROL_WIDTH)));
  }

  private draw(normalized: number): void {
    const clamped = Math.min(1, Math.max(0, normalized));
    const trackY = 9;
    const fillWidth = CONTROL_WIDTH * clamped;

    this.trackBackground.clear();
    this.trackBackground
      .roundRect(0, trackY, CONTROL_WIDTH, 6, 3)
      .fill(TRACK_COLOR);
    this.trackFill.clear();
    if (fillWidth > 0) {
      this.trackFill.roundRect(0, trackY, fillWidth, 6, 3).fill(TEXT_COLOR);
    }
    this.thumb.clear();
    this.thumb
      .circle(fillWidth, 12, 7)
      .fill(this.enabled ? SECONDARY_TEXT_COLOR : DISABLED_COLOR);
  }
}
