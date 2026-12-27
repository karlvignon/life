import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";
import type { LobbyConfig } from "@/shared/content/lobbyConfig";
import { message, type Message } from "@/client/code/Core/I18n/Message";
import { translate } from "@/client/code/Core/I18n/translate";
import type { LobbyScreenState } from "@/client/code/Lobby/Types/LobbyScreen.type";
import { presentBrowser } from "@/client/code/Lobby/Utilities/LobbyBrowserPresentation";
import {
  lobbyFormRows,
  lobbyFormTabs,
  lobbyPresetSummary,
  selectLobbyPreset,
  stepLobbyConfig,
  type LobbySettingKey,
} from "@/client/code/Lobby/Utilities/LobbyForm";
import {
  fitSeatLabel,
  joinSeatNotes,
  presentLobby,
  type SeatStatus,
  type TeamColumn,
} from "@/client/code/Lobby/Utilities/LobbyPresentation";

const BACKDROP = 0x0b1220;
const PANEL_BACKGROUND = 0x111827;
const PANEL_BORDER = 0x374151;
const TEXT = 0xf9fafb;
const MUTED = 0x9ca3af;
const ACCENT = 0x00ff88;
const DISABLED = 0x4b5563;
const BUTTON = 0x1f2937;

const PADDING = 24;
const GAP = 16;
const COLUMN_WIDTH = 240;
/** Équipes côte à côte ; les suivantes passent à la ligne. */
const COLUMNS = 3;
const SEAT_HEIGHT = 26;
const SEAT_FONT_SIZE = 13;
/** Le libellé d'une place commence après sa pastille. */
const SEAT_LABEL_X = 20;
/** Largeur laissée au libellé dans le cadre d'une place, marge comprise. */
const SEAT_LABEL_WIDTH = COLUMN_WIDTH - 12 - SEAT_LABEL_X - 8;
const FORM_WIDTH = 300;
const ROW_HEIGHT = 30;
const STEPPER = 24;
const TAB_HEIGHT = 28;
const TAB_GAP = 6;
const TAB_ACTIVE = 0x163a2e;
const BUTTON_HEIGHT = 32;
const LIST_ROW_HEIGHT = 32;
const MARGIN = 8;
const WARNING = 0xfbbf24;
const MIN_PANEL_WIDTH = FORM_WIDTH + PADDING * 2;

const font = (fontSize: number, fill: number): TextStyleOptions => ({
  fill,
  fontFamily: "monospace",
  fontSize,
});

const SEAT_COLOR: Readonly<Record<SeatStatus, number>> = {
  you: ACCENT,
  taken: TEXT,
  away: MUTED,
  free: DISABLED,
};

export interface LobbyScreenOptions {
  /** Montre le formulaire qui ouvre un lobby sur mesure. */
  readonly devPanel: boolean;
  /** Réglages dont part le formulaire. */
  readonly initialConfig: LobbyConfig;
  /** Le joueur a choisi une place libre d'un lobby de la liste. */
  readonly onJoin: (roomId: string, seat: number) => void;
  /** Il demande une autre place dans sa salle. */
  readonly onTakeSeat: (seat: number) => void;
  /** Il quitte sa salle pour revenir à la liste. */
  readonly onLeave: () => void;
  /** L'hôte demande à lancer la partie. */
  readonly onLaunch: () => void;
  readonly onCreateLobby: (config: LobbyConfig) => void;
  /** Il veut composer son deck. */
  readonly onOpenDeck: () => void;
  /** Il quitte son compte : retour à l'écran de connexion. */
  readonly onSignOut: () => void;
}

/**
 * L'écran d'avant-partie : où en est la connexion, la liste des lobbies et
 * leurs places, puis la salle où l'on attend. Il ne décide rien : il dessine un état et
 * rapporte un clic.
 */
export class LobbyScreen extends Container {
  private readonly backdrop = new Graphics();
  private readonly panel = new Container();
  private state: LobbyScreenState = { kind: "connecting", failures: 0 };
  private config: LobbyConfig;
  /** Lobby de la liste dont on regarde les places. */
  private selectedId: string | null = null;
  private page = 0;
  private screenWidth = 0;
  private screenHeight = 0;
  /** Largeur d'un caractère d'un libellé de place ; 0 tant qu'elle n'est pas mesurée. */
  private seatCharWidth = 0;

  constructor(private readonly options: LobbyScreenOptions) {
    super();
    this.label = "lobby-screen";
    this.config = options.initialConfig;
    // Le fond prend les clics : rien de ce qui est dessous ne les reçoit.
    this.backdrop.eventMode = "static";
    this.addChild(this.backdrop, this.panel);
    this.render();
  }

  show(state: LobbyScreenState): void {
    this.state = state;
    this.visible = true;
    this.render();
  }

  hide(): void {
    this.visible = false;
  }

  /** Recentre l'écran dans cette surface. */
  layout(width: number, height: number): void {
    this.screenWidth = width;
    this.screenHeight = height;
    this.backdrop.clear().rect(0, 0, width, height).fill(BACKDROP);
    // Un grand lobby sur une petite fenêtre : réduit plutôt que coupé.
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

  private render(): void {
    for (const child of this.panel.removeChildren()) {
      child.destroy({ children: true });
    }
    const content = new Container();
    const y =
      this.state.kind === "browsing"
        ? this.drawBrowser(content, this.state)
        : this.drawWaiting(content, this.state);

    const width = Math.max(MIN_PANEL_WIDTH, content.width + PADDING * 2);
    const frame = new Graphics()
      .roundRect(0, 0, width, y + PADDING * 2, 8)
      .fill(PANEL_BACKGROUND)
      .stroke({ color: PANEL_BORDER, width: 1 });
    content.position.set(PADDING, PADDING);
    this.panel.addChild(frame, content);
    this.layout(this.screenWidth, this.screenHeight);
  }

  private drawWaiting(
    content: Container,
    state: Exclude<LobbyScreenState, { kind: "browsing" }>,
  ): number {
    const { title, subtitle, teams, launch } = presentLobby(state);
    let y = this.drawHeader(content, title, subtitle);
    y = this.drawTeams(content, teams, y, this.options.onTakeSeat);
    if (launch) {
      y = this.drawAction(
        content,
        launch.label,
        y,
        launch.enabled,
        this.options.onLaunch,
      );
    }
    if (state.kind === "waiting") {
      y = this.drawAction(
        content,
        message("lobby:room.leave"),
        y,
        true,
        this.options.onLeave,
      );
    }
    return y;
  }

  /** La liste et la création à gauche, les places du lobby choisi à droite. */
  private drawBrowser(
    content: Container,
    state: Extract<LobbyScreenState, { kind: "browsing" }>,
  ): number {
    const view = presentBrowser(
      state.lobbies,
      this.selectedId,
      this.page,
      state.playerId,
    );
    this.page = view.page;
    let y = this.drawHeader(
      content,
      message("lobby:browser.title"),
      view.subtitle,
    );
    if (state.notice) {
      const notice = new Text({
        text: translate(state.notice),
        style: font(13, WARNING),
      });
      notice.y = y + 6;
      content.addChild(notice);
      y = notice.y + notice.height;
    }
    const top = y;
    y += GAP;
    for (const row of view.rows) {
      const line = this.box(
        FORM_WIDTH,
        LIST_ROW_HEIGHT - 4,
        row.selected ? ACCENT : PANEL_BORDER,
        () => {
          this.selectedId = row.roomId;
          this.render();
        },
      );
      const color = row.joinable ? TEXT : MUTED;
      [row.name, row.state, row.seats].forEach((text, column) => {
        const cell = new Text({
          text: translate(text),
          style: font(13, color),
        });
        cell.position.set(10 + column * 105, 6);
        line.addChild(cell);
      });
      line.y = y;
      content.addChild(line);
      y += LIST_ROW_HEIGHT;
    }
    if (view.pageCount > 1) {
      const turn = (by: number) => () => {
        this.page += by;
        this.render();
      };
      const label = new Text({
        text: translate(
          message("lobby:browser.page", {
            page: view.page + 1,
            pageCount: view.pageCount,
          }),
        ),
        style: font(13, MUTED),
      });
      label.anchor.set(0.5, 0);
      label.position.set(FORM_WIDTH / 2, y + 6);
      content.addChild(
        label,
        this.stepper("<", 0, y, view.page > 0, turn(-1)),
        this.stepper(
          ">",
          FORM_WIDTH - STEPPER,
          y,
          view.page < view.pageCount - 1,
          turn(1),
        ),
      );
      y += ROW_HEIGHT;
    }
    y = this.options.devPanel
      ? this.drawForm(content, y)
      : this.drawAction(content, message("lobby:browser.create"), y, true, () =>
          this.options.onCreateLobby(this.config),
        );
    y = this.drawAction(
      content,
      message("lobby:browser.deck"),
      y,
      true,
      this.options.onOpenDeck,
    );
    y = this.drawAction(
      content,
      message("lobby:browser.signOut", { name: state.signedInAs }),
      y,
      true,
      this.options.onSignOut,
    );

    const { detail } = view;
    if (!detail) return y;
    const side = new Container();
    side.position.set(FORM_WIDTH + PADDING * 2, top + GAP);
    const bottom = this.drawTeams(
      side,
      detail.teams,
      this.drawHeader(side, detail.name, detail.hint),
      (seat) => this.options.onJoin(detail.roomId, seat),
    );
    content.addChild(side);
    return Math.max(y, side.y + bottom);
  }

  private drawHeader(content: Container, title: Message, subtitle: Message) {
    const heading = new Text({ text: translate(title), style: font(22, TEXT) });
    const line = new Text({
      text: translate(subtitle),
      style: font(14, MUTED),
    });
    line.y = heading.height + 6;
    content.addChild(heading, line);
    return line.y + line.height;
  }

  private drawTeams(
    content: Container,
    teams: ReadonlyArray<TeamColumn>,
    top: number,
    onPick: (seat: number) => void,
  ): number {
    let y = top;
    for (let start = 0; start < teams.length; start += COLUMNS) {
      const line = teams.slice(start, start + COLUMNS);
      y += GAP;
      line.forEach((team, index) => {
        const column = this.teamColumn(team, onPick);
        column.position.set(index * COLUMN_WIDTH, y);
        content.addChild(column);
      });
      y += 28 + Math.max(...line.map((t) => t.seats.length)) * SEAT_HEIGHT;
    }
    return y;
  }

  /**
   * Caractères qu'un libellé de place peut tenir sans sortir de sa colonne.
   * La police est à chasse fixe : une seule mesure suffit.
   */
  private seatLabelLength(): number {
    if (this.seatCharWidth === 0) {
      const probe = new Text({
        text: "0".repeat(10),
        style: font(SEAT_FONT_SIZE, TEXT),
      });
      this.seatCharWidth = probe.width / 10;
      probe.destroy();
    }
    return Math.floor(SEAT_LABEL_WIDTH / this.seatCharWidth);
  }

  private teamColumn(
    team: TeamColumn,
    onPick: (seat: number) => void,
  ): Container {
    const column = new Container();
    const swatch = new Graphics().roundRect(0, 3, 12, 12, 2).fill(team.color);
    const name = new Text({
      text: translate(team.label),
      style: font(14, TEXT),
    });
    name.x = 20;
    column.addChild(swatch, name);
    team.seats.forEach((seat, row) => {
      const y = 24 + row * SEAT_HEIGHT;
      const line = seat.selectable
        ? this.box(COLUMN_WIDTH - 12, SEAT_HEIGHT - 2, PANEL_BORDER, () =>
            onPick(seat.seat),
          )
        : new Container();
      line.y = y;
      const mark = new Graphics().circle(8, 12, 4);
      if (seat.status === "free") mark.stroke({ color: MUTED, width: 1 });
      else mark.fill(seat.status === "away" ? MUTED : team.color);
      const label = new Text({
        text: fitSeatLabel(
          translate(seat.name),
          joinSeatNotes(seat.notes.map(translate)),
          this.seatLabelLength(),
        ),
        style: font(
          SEAT_FONT_SIZE,
          seat.selectable ? MUTED : SEAT_COLOR[seat.status],
        ),
      });
      label.position.set(SEAT_LABEL_X, 4);
      line.addChild(mark, label);
      column.addChild(line);
    });
    return column;
  }

  private drawAction(
    content: Container,
    label: Message,
    top: number,
    enabled: boolean,
    onPress: () => void,
  ): number {
    const button = this.button(
      translate(label),
      FORM_WIDTH,
      BUTTON_HEIGHT,
      enabled,
      onPress,
    );
    button.y = top + GAP;
    content.addChild(button);
    return button.y + BUTTON_HEIGHT;
  }

  /** Un cadre cliquable, à remplir. */
  private box(
    width: number,
    height: number,
    border: number,
    onPress: () => void,
  ): Container {
    const box = new Container();
    box.addChild(
      new Graphics()
        .roundRect(0, 0, width, height, 4)
        .fill(BUTTON)
        .stroke({ color: border, width: 1 }),
    );
    box.eventMode = "static";
    box.cursor = "pointer";
    box.on("pointertap", onPress);
    return box;
  }

  private drawForm(content: Container, top: number): number {
    let y = top + GAP;
    const rule = new Graphics()
      .moveTo(0, y)
      .lineTo(FORM_WIDTH, y)
      .stroke({ color: PANEL_BORDER, width: 1 });
    y += GAP;
    const heading = new Text({
      text: translate(message("lobby:form.title")),
      style: font(14, ACCENT),
    });
    heading.y = y;
    content.addChild(rule, heading);
    y += heading.height + 10;

    // Un onglet par façon de créer : sur mesure, ou un preset tout fait.
    const tabs = lobbyFormTabs(this.config);
    const tabWidth = (FORM_WIDTH - TAB_GAP * (tabs.length - 1)) / tabs.length;
    tabs.forEach(({ preset, label, active }, index) => {
      const tab = this.tab(translate(label), tabWidth, active, () =>
        this.selectPreset(preset),
      );
      tab.position.set(index * (tabWidth + TAB_GAP), y);
      content.addChild(tab);
    });
    y += TAB_HEIGHT + 10;

    const summary = lobbyPresetSummary(this.config);
    if (summary !== null) {
      // Un preset n'a rien à régler : il dit seulement ce qu'il crée.
      const line = new Text({
        text: translate(summary),
        style: font(12, MUTED),
      });
      line.y = y + 6;
      content.addChild(line);
      y += ROW_HEIGHT;
    }
    for (const row of lobbyFormRows(this.config)) {
      const label = new Text({
        text: translate(row.label),
        style: font(13, TEXT),
      });
      label.y = y + 6;
      const value = new Text({
        text: translate(row.text),
        style: font(13, TEXT),
      });
      value.anchor.set(0.5, 0);
      value.position.set(FORM_WIDTH - STEPPER - 30, y + 6);
      content.addChild(
        label,
        value,
        this.stepper(
          "−",
          FORM_WIDTH - STEPPER * 2 - 60,
          y,
          row.canDecrease,
          () => this.step(row.key, -1),
        ),
        this.stepper("+", FORM_WIDTH - STEPPER, y, row.canIncrease, () =>
          this.step(row.key, 1),
        ),
      );
      y += ROW_HEIGHT;
    }

    const create = this.button(
      translate(message("lobby:form.create")),
      FORM_WIDTH,
      BUTTON_HEIGHT,
      true,
      () => this.options.onCreateLobby(this.config),
    );
    create.y = y + 6;
    content.addChild(create);
    return create.y + BUTTON_HEIGHT;
  }

  private step(key: LobbySettingKey, direction: -1 | 1): void {
    this.config = stepLobbyConfig(this.config, key, direction);
    this.render();
  }

  private selectPreset(preset: number): void {
    this.config = selectLobbyPreset(this.config, preset);
    this.render();
  }

  /** Un onglet : celui qui est ouvert se détache, les autres se cliquent. */
  private tab(
    text: string,
    width: number,
    active: boolean,
    onPress: () => void,
  ): Container {
    const tab = new Container();
    const background = new Graphics()
      .roundRect(0, 0, width, TAB_HEIGHT, 4)
      .fill(active ? TAB_ACTIVE : BUTTON)
      .stroke({ color: active ? ACCENT : PANEL_BORDER, width: 1 });
    const label = new Text({ text, style: font(13, active ? ACCENT : MUTED) });
    label.anchor.set(0.5);
    label.position.set(width / 2, TAB_HEIGHT / 2);
    tab.addChild(background, label);
    if (!active) {
      tab.eventMode = "static";
      tab.cursor = "pointer";
      tab.on("pointertap", onPress);
    }
    return tab;
  }

  private stepper(
    sign: string,
    x: number,
    y: number,
    enabled: boolean,
    onPress: () => void,
  ): Container {
    const button = this.button(sign, STEPPER, STEPPER, enabled, onPress);
    button.position.set(x, y + 2);
    return button;
  }

  private button(
    text: string,
    width: number,
    height: number,
    enabled: boolean,
    onPress: () => void,
  ): Container {
    const button = new Container();
    const background = new Graphics()
      .roundRect(0, 0, width, height, 4)
      .fill(BUTTON)
      .stroke({ color: enabled ? ACCENT : PANEL_BORDER, width: 1 });
    const label = new Text({
      text,
      style: font(13, enabled ? ACCENT : DISABLED),
    });
    label.anchor.set(0.5);
    label.position.set(width / 2, height / 2);
    button.addChild(background, label);
    if (enabled) {
      button.eventMode = "static";
      button.cursor = "pointer";
      button.on("pointertap", onPress);
    }
    return button;
  }
}
