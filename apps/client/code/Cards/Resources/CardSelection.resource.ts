import {
  nextRotation,
  type CellOffset,
  type GridRotation,
  type MapGrid,
} from "@/shared/content/map/grid";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { Card } from "@/shared/content/cards/Card";
import type {
  CardId,
  EssenceFamily,
} from "@/shared/content/cards/CardCatalog.type";
import { projectCard, type PlacementPreview } from "../Utilities/CardPlacement";

/**
 * Sélection courante du créateur : famille, carte, rotation et case visée.
 * `revision` change à chaque modification visible par les sélecteurs.
 */
export class CardSelection {
  private selectedFamily: EssenceFamily;
  private selectedCard: Card | null = null;
  private previewOrigin: CellOffset | null = null;
  private placementRotation: GridRotation = 0;
  private currentRevision = 0;

  /** `grid` : la carte sur laquelle le motif se tourne et se pose. */
  constructor(
    initialFamily: EssenceFamily,
    private readonly grid: MapGrid<GridRotation>,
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
    this.placementRotation = 0;
    this.currentRevision++;
  }

  clearSelectedCard(): void {
    if (!this.selectedCard) return;
    this.selectedCard = null;
    this.previewOrigin = null;
    this.placementRotation = 0;
    this.currentRevision++;
  }

  getSelectedCardId(): CardId | null {
    return this.selectedCard?.id ?? null;
  }

  getPlacementRotation(): GridRotation {
    return this.placementRotation;
  }

  /** Sans effet tant qu'aucune carte n'est sélectionnée. */
  rotatePlacementClockwise(): void {
    if (!this.selectedCard) return;
    this.placementRotation = nextRotation(this.grid, this.placementRotation);
    this.currentRevision++;
  }

  setPreviewOrigin(origin: CellOffset | null): void {
    this.previewOrigin = this.selectedCard ? origin : null;
  }

  /**
   * Motif de la carte sélectionnée, orienté et posé sur la case visée, ou
   * null sans carte ni case.
   */
  getPlacementPreview(): PlacementPreview | null {
    const card = this.selectedCard;
    const origin = this.previewOrigin;
    if (!card || !origin) return null;

    return projectCard(this.grid, card, origin, this.placementRotation);
  }
}

export const CardSelectionResource =
  defineResource<CardSelection>("cards.selection");
