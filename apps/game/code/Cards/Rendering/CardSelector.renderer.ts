import type { EventEmitter } from "@/client/code/Core/Events/FrameEventQueue";
import { message, type Message } from "@/client/code/Core/I18n/Message";
import type { MapIntentMap } from "@/client/code/Map/main";
import type { ParentLayoutBounds } from "../../Core/Rendering/Layout";
import { Container, Graphics } from "pixi.js";
import type { Card } from "@/shared/content/cards/Card";
import {
  CARD_VIEW_HEIGHT,
  CARD_VIEW_WIDTH,
  CardRenderer,
  type CardMarks,
} from "./Card.renderer";
import type { CardEvents } from "@/client/code/Cards/Types/CardUi.type";
import { ButtonRenderer } from "./Button.renderer";
import { ClearButtonRenderer } from "./ClearButton.renderer";
import { PlayNoticeRenderer } from "./PlayNotice.renderer";
import { RotationControlRenderer } from "./RotationControl.renderer";
import type { GridRotation } from "@/shared/content/map/grid";
import {
  DEFAULT_CREATE_BUTTONS_UI_LAYOUT,
  type CreateButtonsUiLayoutConfig,
} from "@/client/code/Cards/Types/CardUi.type";
import { type CardId } from "@/shared/content/cards/CardCatalog.type";

const HORIZONTAL_MARGIN = 12;
const MINIMUM_CARD_STRIDE = 28;
const HOVER_SCALE = 1.075;
const ACTIVE_SCALE = 1.025;
const HOVER_LIFT = 22;
const ACTIVE_LIFT = 5;
const CONTROLS_GAP = 7;
const CONTROLS_HAND_GAP = 10;
const CONTROLS_MARGIN = 12;
const HAND_SHELF_HEIGHT = 28;
const CREATE_CARD_ACCENT = 0x22c55e;
const PLAY_NOTICE_HAND_GAP = 34;

/** Une carte de la main, avec ce que le joueur peut en faire. */
export interface HandCard extends CardMarks {
  readonly card: Card;
}

export interface CardHandLayout {
  readonly scale: number;
  readonly stride: number;
  readonly startX: number;
  readonly baseY: number;
  readonly totalWidth: number;
  readonly renderedCardWidth: number;
  readonly renderedCardHeight: number;
}

export interface CardHandLayoutOptions {
  readonly horizontalMargin?: number;
  readonly marginBottom?: number;
  readonly cardGap?: number;
  readonly minimumCardStride?: number;
}

/** Main de cartes du joueur actif, avec les commandes de pose. */
export class CardSelectorRenderer extends Container {
  private readonly handShelf = new Graphics();
  private readonly handLayer = new Container();
  private readonly controlsGroup = new Container();
  private cardViews: CardRenderer[] = [];
  private readonly createCardButton: ButtonRenderer;
  private readonly rotationControl: RotationControlRenderer;
  private readonly clearButton: ClearButtonRenderer;
  private readonly playNotice = new PlayNoticeRenderer();
  private readonly layoutConfig: CreateButtonsUiLayoutConfig;
  private readonly events: CardEvents;
  private parentBounds: ParentLayoutBounds = { width: 0, height: 0 };

  private readonly onCardHoverChanged = (): void => {
    this.layoutCards();
  };

  constructor(
    events: CardEvents,
    mapEvents: EventEmitter<MapIntentMap>,
    rotationShortcutLabel: Message,
    layoutConfig: CreateButtonsUiLayoutConfig = DEFAULT_CREATE_BUTTONS_UI_LAYOUT,
  ) {
    super();

    this.events = events;
    this.createCardButton = new ButtonRenderer({
      label: message("cards:hand.createCard"),
      accentColor: CREATE_CARD_ACCENT,
      onPress: () => events.emit("card-creator:open", undefined),
    });
    this.rotationControl = new RotationControlRenderer(
      events,
      rotationShortcutLabel,
    );
    this.clearButton = new ClearButtonRenderer(mapEvents);
    this.layoutConfig = {
      ...DEFAULT_CREATE_BUTTONS_UI_LAYOUT,
      ...layoutConfig,
    };

    this.handLayer.label = "cardHand";
    this.handLayer.sortableChildren = true;
    this.controlsGroup.label = "cardControls";
    this.controlsGroup.addChild(
      this.createCardButton,
      this.rotationControl,
      this.clearButton,
    );
    this.addChild(
      this.handShelf,
      this.handLayer,
      this.controlsGroup,
      this.playNotice,
    );
  }

  /** Remplace les cartes affichées par celles de la main, dans son ordre. */
  setCards(cards: ReadonlyArray<HandCard>): void {
    for (const cardView of this.cardViews) {
      this.handLayer.removeChild(cardView);
      cardView.destroy();
    }
    this.cardViews = cards.map(
      ({ card, ...marks }) =>
        new CardRenderer(this.events, card, this.onCardHoverChanged, marks),
    );
    if (this.cardViews.length > 0) this.handLayer.addChild(...this.cardViews);
    this.layoutCards();
    this.layoutControls();
  }

  /**
   * Montre ce qu'il est advenu de la dernière carte : pourquoi elle n'a pas
   * été jouée, ou (`success`) qu'elle est sauvegardée. `null` l'efface.
   */
  syncPlayNotice(notice: Message | null, success = false): void {
    this.playNotice.show(notice, success);
    this.layoutPlayNotice();
  }

  syncSelectedCard(selectedCardId: CardId | null): void {
    for (const cardView of this.cardViews) {
      cardView.setActive(cardView.getCardId() === selectedCardId);
    }
    this.layoutCards();
  }

  syncRotation(rotation: GridRotation, enabled: boolean): void {
    this.rotationControl.setState(rotation, enabled);
  }

  syncRotationShortcut(shortcutLabel: Message): void {
    this.rotationControl.setShortcutLabel(shortcutLabel);
  }

  layoutWithinParent(bounds: ParentLayoutBounds): void {
    this.parentBounds = {
      width: Math.max(0, bounds.width),
      height: Math.max(0, bounds.height),
    };
    this.layoutCards();
    this.layoutControls();
    this.layoutPlayNotice();
  }

  private layoutCards(): void {
    const layout = computeCardHandLayout(
      this.parentBounds,
      this.cardViews.length,
      {
        horizontalMargin: HORIZONTAL_MARGIN,
        marginBottom: this.layoutConfig.marginBottom,
        cardGap: this.layoutConfig.buttonGap,
      },
    );

    for (const [index, cardView] of this.cardViews.entries()) {
      const isHovered = cardView.isHovered();
      const isActive = cardView.isActive();
      const stateScale = isHovered ? HOVER_SCALE : isActive ? ACTIVE_SCALE : 1;
      const renderScale = layout.scale * stateScale;
      const baseCenterX =
        layout.startX + index * layout.stride + layout.renderedCardWidth / 2;
      const renderedWidth = CARD_VIEW_WIDTH * renderScale;
      const renderedHeight = CARD_VIEW_HEIGHT * renderScale;
      const unclampedX = baseCenterX - renderedWidth / 2;
      const maximumX = Math.max(0, this.parentBounds.width - renderedWidth);
      const x = clamp(unclampedX, 0, maximumX);
      const lift = isHovered ? HOVER_LIFT : isActive ? ACTIVE_LIFT : 0;
      const scaleLift = Math.max(0, renderedHeight - layout.renderedCardHeight);
      const y = Math.max(0, layout.baseY - lift * layout.scale - scaleLift);

      cardView.scale.set(renderScale);
      cardView.position.set(x, y);
      cardView.zIndex = isHovered ? 2_000 : isActive ? 1_000 : index;
    }

    this.redrawHandShelf(layout, this.cardViews.length);
  }

  private layoutControls(): void {
    const gap = this.layoutConfig.buttonGap ?? CONTROLS_GAP;
    // Alignées à droite au-dessus de la main : la rotation, puis une ligne
    // « créer une carte » + « vider ». Deux lignes seulement, pour rester
    // sous la jauge de stamina.
    const bottomRowWidth =
      this.createCardButton.width + gap + this.clearButton.width;
    const controlsWidth = Math.max(this.rotationControl.width, bottomRowWidth);
    const bottomRowY = this.rotationControl.height + gap;
    this.rotationControl.position.set(
      controlsWidth - this.rotationControl.width,
      0,
    );
    this.createCardButton.position.set(
      controlsWidth - bottomRowWidth,
      bottomRowY,
    );
    this.clearButton.position.set(
      controlsWidth - this.clearButton.width,
      bottomRowY,
    );
    const controlsHeight =
      bottomRowY +
      Math.max(this.createCardButton.height, this.clearButton.height);
    const handLayout = computeCardHandLayout(
      this.parentBounds,
      this.cardViews.length,
      {
        horizontalMargin: HORIZONTAL_MARGIN,
        marginBottom: this.layoutConfig.marginBottom,
        cardGap: this.layoutConfig.buttonGap,
      },
    );
    const x = Math.max(
      0,
      this.parentBounds.width - controlsWidth - CONTROLS_MARGIN,
    );
    const preferredY = handLayout.baseY - controlsHeight - CONTROLS_HAND_GAP;
    this.controlsGroup.position.set(x, Math.max(CONTROLS_MARGIN, preferredY));
  }

  /** Centré au-dessus de la main, là où le joueur regarde ses cartes. */
  private layoutPlayNotice(): void {
    const handLayout = computeCardHandLayout(
      this.parentBounds,
      this.cardViews.length,
      {
        horizontalMargin: HORIZONTAL_MARGIN,
        marginBottom: this.layoutConfig.marginBottom,
        cardGap: this.layoutConfig.buttonGap,
      },
    );
    this.playNotice.position.set(
      Math.max(0, (this.parentBounds.width - this.playNotice.width) / 2),
      Math.max(
        0,
        handLayout.baseY - this.playNotice.height - PLAY_NOTICE_HAND_GAP,
      ),
    );
  }

  private redrawHandShelf(layout: CardHandLayout, cardCount: number): void {
    this.handShelf.clear();
    if (cardCount === 0 || layout.totalWidth <= 0) {
      return;
    }

    const shelfX = Math.max(0, layout.startX - 8);
    const shelfWidth = Math.min(
      this.parentBounds.width - shelfX,
      layout.totalWidth + 16,
    );
    const shelfY = Math.min(
      this.parentBounds.height - HAND_SHELF_HEIGHT,
      layout.baseY + layout.renderedCardHeight - 15,
    );
    if (shelfWidth <= 0 || shelfY < 0) {
      return;
    }

    this.handShelf
      .roundRect(shelfX, shelfY, shelfWidth, HAND_SHELF_HEIGHT, 12)
      .fill({ color: 0x080d18, alpha: 0.72 })
      .stroke({ width: 1, color: 0x526178, alpha: 0.75 });
  }
}

/** Calcule une main centree qui se chevauche avant de reduire les cartes. */
export function computeCardHandLayout(
  bounds: ParentLayoutBounds,
  cardCount: number,
  options: CardHandLayoutOptions = {},
): CardHandLayout {
  const safeCardCount = Math.max(0, Math.floor(cardCount));
  const horizontalMargin = Math.max(
    0,
    options.horizontalMargin ?? HORIZONTAL_MARGIN,
  );
  const marginBottom = Math.max(0, options.marginBottom ?? 12);
  const cardGap = Math.max(0, options.cardGap ?? 8);
  const minimumCardStride = Math.max(
    1,
    options.minimumCardStride ?? MINIMUM_CARD_STRIDE,
  );
  const availableWidth = Math.max(0, bounds.width - horizontalMargin * 2);

  if (safeCardCount === 0 || availableWidth === 0) {
    return {
      scale: 0,
      stride: 0,
      startX: Math.min(horizontalMargin, Math.max(0, bounds.width)),
      baseY: Math.max(0, bounds.height - marginBottom),
      totalWidth: 0,
      renderedCardWidth: 0,
      renderedCardHeight: 0,
    };
  }

  const crowdedBaseWidth =
    CARD_VIEW_WIDTH + (safeCardCount - 1) * minimumCardStride;
  const scale = Math.min(
    1,
    availableWidth / crowdedBaseWidth,
    availableWidth / CARD_VIEW_WIDTH,
  );
  const renderedCardWidth = CARD_VIEW_WIDTH * scale;
  const renderedCardHeight = CARD_VIEW_HEIGHT * scale;
  const fullStride = (CARD_VIEW_WIDTH + cardGap) * scale;
  const fittingStride =
    safeCardCount > 1
      ? Math.max(0, (availableWidth - renderedCardWidth) / (safeCardCount - 1))
      : 0;
  const stride = safeCardCount > 1 ? Math.min(fullStride, fittingStride) : 0;
  const totalWidth = renderedCardWidth + stride * (safeCardCount - 1);
  const startX = Math.max(
    0,
    horizontalMargin + (availableWidth - totalWidth) / 2,
  );
  const baseY = Math.max(0, bounds.height - marginBottom - renderedCardHeight);

  return {
    scale,
    stride,
    startX,
    baseY,
    totalWidth,
    renderedCardWidth,
    renderedCardHeight,
  };
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}
