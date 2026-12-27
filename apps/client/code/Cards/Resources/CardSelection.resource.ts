import type { CellOffset, MapGrid } from "@/shared/content/map/grid";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { Card } from "@/shared/content/cards/Card";
import type {
  CardId,
  EssenceFamily,
} from "@/shared/content/cards/CardCatalog.type";
import { projectCard, type PlacementPreview } from "../Utilities/CardPlacement";

/**
 * Sélection courante du créateur : famille, carte et case visée.
 * `revision` change à chaque modification visible par les sélecteurs.
 */
export class CardSelection {
  private selectedFamily: EssenceFamily;
  private selectedCard: Card | null = null;
  private previewOrigin: CellOffset | null = null;
  private currentRevision = 0;

  /** `grid` : la carte sur laquelle le motif se pose. */
  constructor(
    initialFamily: EssenceFamily,
    private readonly grid: MapGrid,
  ) {
    this.selectedFamily = initialFamily;
  }

  get revision(): number {
    return this.currentRevision;
  }

  setSelectedFamily(family: EssenceFamily): void {
    if (this.selectedFamily.id === family.id) {
      return;
    }

    this.selectedFamily = family;
    this.clearSelectedCard();
    this.currentRevision++;
  }

  getSelectedFamily(): EssenceFamily {
    return this.selectedFamily;
  }

  toggleSelectedCard(card: Card): void {
    if (card.familyId !== this.selectedFamily.id) {
      return;
    }

    if (this.selectedCard?.id === card.id) {
      this.clearSelectedCard();
      return;
    }

    this.selectedCard = card;
    this.previewOrigin = null;
    this.currentRevision++;
  }

  clearSelectedCard(): void {
    if (!this.selectedCard) return;
    this.selectedCard = null;
    this.previewOrigin = null;
    this.currentRevision++;
  }

  getSelectedCardId(): CardId | null {
    return this.selectedCard?.id ?? null;
  }

  setPreviewOrigin(origin: CellOffset | null): void {
    this.previewOrigin = this.selectedCard ? origin : null;
  }

  /**
   * Motif de la carte sélectionnée, posé sur la case visée, ou null sans carte ni case.
   */
  getPlacementPreview(): PlacementPreview | null {
    const card = this.selectedCard;
    const origin = this.previewOrigin;
    if (!card || !origin) return null;

    return projectCard(this.grid, card, origin);
  }
}

export const CardSelectionResource =
  defineResource<CardSelection>("cards.selection");
