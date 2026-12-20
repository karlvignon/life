import type { CellOffset } from "@/shared/contracts/Grid";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { Card } from "../Model/Card";
import { Placeable, type PlaceableRotation } from "../Model/Placeable";
import type { CardId, EssenceFamily } from "../Types/CardUi.type";

/**
 * Sélection courante du créateur : famille, carte, rotation et case visée.
 * `revision` change à chaque modification visible par les sélecteurs.
 */
export class CardSelection {
  private selectedFamily: EssenceFamily;
  private selectedCard: Card | null = null;
  private selectedPlaceable: Placeable | null = null;
  private previewOrigin: CellOffset | null = null;
  private placementRotation: PlaceableRotation = 0;
  private currentRevision = 0;

  constructor(initialFamily: EssenceFamily) {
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
    this.selectedPlaceable = new Placeable(
      card.pattern,
      card.essence,
      0,
      0,
      card.behaviors,
    );
    this.currentRevision++;
  }

  clearSelectedCard(): void {
    if (!this.selectedCard) return;
    this.selectedCard = null;
    this.selectedPlaceable = null;
    this.previewOrigin = null;
    this.placementRotation = 0;
    this.currentRevision++;
  }

  getSelectedCardId(): CardId | null {
    return this.selectedCard?.id ?? null;
  }

  getSelectedCardStaminaCost(): number | null {
    return this.selectedCard?.staminaCost ?? null;
  }

  getSelectedPlaceable(): Placeable | null {
    return this.selectedPlaceable;
  }

  getPlacementRotation(): PlaceableRotation {
    return this.placementRotation;
  }

  /** Sans effet tant qu'aucune carte n'est sélectionnée. */
  rotatePlacementClockwise(): void {
    if (!this.selectedPlaceable) return;
    this.placementRotation = ((this.placementRotation + 90) %
      360) as PlaceableRotation;
    this.selectedPlaceable = this.selectedPlaceable.withRotation(
      this.placementRotation,
    );
    this.currentRevision++;
  }

  setPreviewOrigin(origin: CellOffset | null): void {
    this.previewOrigin = this.selectedPlaceable ? origin : null;
  }

  /** Motif positionné sur la case visée, ou null sans carte ni case. */
  getPreviewPlaceable(): Placeable | null {
    if (!this.selectedPlaceable || !this.previewOrigin) {
      return null;
    }

    return this.selectedPlaceable.withOrigin(
      this.previewOrigin.x,
      this.previewOrigin.y,
    );
  }
}

export const CardSelectionResource =
  defineResource<CardSelection>("cards.selection");
