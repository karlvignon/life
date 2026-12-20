import type {
  CardCellDefinition,
  CardId,
  EssenceFamilyId,
  EssenceId,
} from "@/shared/cards/Card.type";
import {
  CUSTOM_CARD_GRID_SIZE,
  customCardCost,
  customCardIssues,
  type CustomCardDraft,
  type CustomCardIssue,
} from "@/shared/cards/CustomCard";
import { defineResource } from "../../Core/ECS/ComponentType";

/**
 * Carte en cours de création par le joueur : une grille vide au départ, une
 * famille à choisir et l'essence posée par le prochain clic sur une case.
 * `revision` change à chaque modification visible par la modale.
 */
export class CardCreator {
  private opened = false;
  private familyId: EssenceFamilyId | null = null;
  private essenceId: EssenceId | null = null;
  private readonly cellsByKey = new Map<string, CardCellDefinition>();
  private currentRevision = 0;

  get revision(): number {
    return this.currentRevision;
  }

  get isOpen(): boolean {
    return this.opened;
  }

  get selectedFamilyId(): EssenceFamilyId | null {
    return this.familyId;
  }

  /** Essence assignée aux prochaines cases ; `null` pour celle de la famille. */
  get selectedEssenceId(): EssenceId | null {
    return this.essenceId;
  }

  get cells(): ReadonlyArray<CardCellDefinition> {
    return [...this.cellsByKey.values()];
  }

  get cost(): number {
    return customCardCost(this.toDraft("", ""));
  }

  /** Ce qui empêche encore de valider la carte ; vide quand elle est prête. */
  get issues(): ReadonlyArray<CustomCardIssue> {
    return customCardIssues(this.toDraft("", ""));
  }

  /** Ouvre le créateur sur une carte vierge : la création repart de zéro. */
  open(): void {
    if (this.opened) return;
    this.opened = true;
    this.familyId = null;
    this.essenceId = null;
    this.cellsByKey.clear();
    this.currentRevision++;
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.currentRevision++;
  }

  /**
   * Change de famille. Les cases gardent leur place mais reviennent à
   * l'essence de la nouvelle famille : une essence assignée lui est propre.
   */
  selectFamily(familyId: EssenceFamilyId): void {
    if (!this.opened || this.familyId === familyId) return;
    this.familyId = familyId;
    this.essenceId = null;
    for (const [key, { x, y }] of this.cellsByKey) {
      this.cellsByKey.set(key, { x, y });
    }
    this.currentRevision++;
  }

  selectEssence(essenceId: EssenceId | null): void {
    if (!this.opened || this.essenceId === essenceId) return;
    this.essenceId = essenceId;
    this.currentRevision++;
  }

  /** Pose une cellule sur une case vide, ou retire celle qui s'y trouve. */
  toggleCell(x: number, y: number): void {
    if (!this.opened || !isInsideGrid(x) || !isInsideGrid(y)) return;
    const key = `${x}:${y}`;
    if (!this.cellsByKey.delete(key)) {
      this.cellsByKey.set(
        key,
        this.essenceId === null
          ? { x, y }
          : { x, y, essenceId: this.essenceId },
      );
    }
    this.currentRevision++;
  }

  toDraft(id: CardId, label: string): CustomCardDraft {
    return { id, label, familyId: this.familyId, cells: this.cells };
  }
}

function isInsideGrid(coordinate: number): boolean {
  return (
    Number.isSafeInteger(coordinate) &&
    coordinate >= 0 &&
    coordinate < CUSTOM_CARD_GRID_SIZE
  );
}

export const CardCreatorResource = defineResource<CardCreator>("cards.creator");
