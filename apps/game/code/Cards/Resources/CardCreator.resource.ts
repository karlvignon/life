import type {
  CardId,
  EssenceFamilyId,
  EssenceId,
} from "@/shared/cards/Card.type";
import type { CardPowerId } from "@/shared/cards/CardPower";
import {
  CUSTOM_CARD_GRID_SIZE,
  customCardCost,
  customCardIssues,
  type CustomCardCellDraft,
  type CustomCardDraft,
  type CustomCardIssue,
} from "@/shared/cards/CustomCard";
import { defineResource } from "../../Core/ECS/ComponentType";

/**
 * Carte en cours de création par le joueur. La grille part vide ; la famille,
 * l'essence et les pouvoirs sélectionnés forment le « pinceau » que le
 * prochain clic pose sur une case. Chaque cellule garde donc les siens.
 * `revision` change à chaque modification visible par la modale.
 */
export class CardCreator {
  private opened = false;
  private familyId: EssenceFamilyId | null = null;
  private essenceId: EssenceId | null = null;
  private readonly powerIds = new Set<CardPowerId>();
  private readonly cellsByKey = new Map<string, CustomCardCellDraft>();
  private currentRevision = 0;

  get revision(): number {
    return this.currentRevision;
  }

  get isOpen(): boolean {
    return this.opened;
  }

  /** Famille des prochaines cellules ; `null` tant qu'aucune n'est choisie. */
  get selectedFamilyId(): EssenceFamilyId | null {
    return this.familyId;
  }

  /** Essence des prochaines cellules ; `null` pour celle de leur famille. */
  get selectedEssenceId(): EssenceId | null {
    return this.essenceId;
  }

  /** Pouvoirs donnés aux prochaines cellules. */
  get selectedPowerIds(): ReadonlyArray<CardPowerId> {
    return [...this.powerIds];
  }

  get cells(): ReadonlyArray<CustomCardCellDraft> {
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
    this.powerIds.clear();
    this.cellsByKey.clear();
    this.currentRevision++;
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.currentRevision++;
  }

  /**
   * Change la famille des prochaines cellules. L'essence et les pouvoirs
   * sélectionnés repartent de zéro : ils sont propres à une famille. Les
   * cellules déjà posées ne changent pas.
   */
  selectFamily(familyId: EssenceFamilyId): void {
    if (!this.opened || this.familyId === familyId) return;
    this.familyId = familyId;
    this.essenceId = null;
    this.powerIds.clear();
    this.currentRevision++;
  }

  selectEssence(essenceId: EssenceId | null): void {
    if (!this.opened || this.essenceId === essenceId) return;
    this.essenceId = essenceId;
    this.currentRevision++;
  }

  /** Ajoute un pouvoir aux prochaines cellules, ou le retire s'il y est. */
  togglePower(powerId: CardPowerId): void {
    if (!this.opened) return;
    if (!this.powerIds.delete(powerId)) this.powerIds.add(powerId);
    this.currentRevision++;
  }

  /**
   * Pose sur une case vide la cellule décrite par la sélection courante. Sur
   * une case occupée : retire la cellule si elle est identique à la sélection,
   * la remplace sinon. Sans famille choisie, seul le retrait est possible.
   */
  toggleCell(x: number, y: number): void {
    if (!this.opened || !isInsideGrid(x) || !isInsideGrid(y)) return;
    const key = `${x}:${y}`;
    const current = this.cellsByKey.get(key);
    const brush = this.brushAt(x, y);

    if (current && (!brush || isSameCell(current, brush))) {
      this.cellsByKey.delete(key);
    } else if (brush) {
      this.cellsByKey.set(key, brush);
    } else {
      return;
    }
    this.currentRevision++;
  }

  toDraft(id: CardId, label: string): CustomCardDraft {
    return { id, label, cells: this.cells };
  }

  private brushAt(x: number, y: number): CustomCardCellDraft | null {
    if (this.familyId === null) return null;
    return {
      x,
      y,
      familyId: this.familyId,
      ...(this.essenceId !== null && { essenceId: this.essenceId }),
      ...(this.powerIds.size > 0 && { powerIds: [...this.powerIds].sort() }),
    };
  }
}

function isSameCell(a: CustomCardCellDraft, b: CustomCardCellDraft): boolean {
  const aPowers = a.powerIds ?? [];
  const bPowers = b.powerIds ?? [];
  return (
    a.familyId === b.familyId &&
    a.essenceId === b.essenceId &&
    aPowers.length === bPowers.length &&
    aPowers.every((powerId) => bPowers.includes(powerId))
  );
}

function isInsideGrid(coordinate: number): boolean {
  return (
    Number.isSafeInteger(coordinate) &&
    coordinate >= 0 &&
    coordinate < CUSTOM_CARD_GRID_SIZE
  );
}

export const CardCreatorResource = defineResource<CardCreator>("cards.creator");
