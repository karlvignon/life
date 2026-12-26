import type {
  CardId,
  EssenceFamilyId,
  EssenceId,
} from "@/server/src/content/cards/Card.type";
import type { CardPowerId } from "@/server/src/content/cards/CardPower";
import {
  customCardCost,
  customCardIssues,
  isInsideCustomCardGrid,
  type CustomCardCellDraft,
  type CustomCardDraft,
  type CustomCardIssue,
} from "@/server/src/content/cards/CustomCard";
import { defineResource } from "../../Core/ECS/ComponentType";

/** Carte de la main dont le créateur repart. */
export interface EditedCard {
  readonly cardId: CardId;
  readonly label: string;
  /** Son dessin, en coordonnées de la grille (`cardDraftCells`). */
  readonly cells: ReadonlyArray<CustomCardCellDraft>;
  /**
   * Vrai pour une carte créée pendant la partie : la nouvelle prend sa
   * place. Faux pour une carte verrouillée : la nouvelle en est une copie.
   */
  readonly replaceable: boolean;
}

/**
 * Carte en cours de création par le joueur. La grille part vide, ou du
 * dessin d'une carte de sa main ; la famille, l'essence et les pouvoirs
 * sélectionnés forment le « pinceau » que le prochain clic pose sur une
 * case. Chaque cellule garde donc les siens. `revision` change à chaque
 * modification visible par la modale.
 */
export class CardCreator {
  private opened = false;
  private edited: EditedCard | null = null;
  private saved = false;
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

  /** Carte dont le dessin est parti ; `null` pour une carte vierge. */
  get editedCard(): EditedCard | null {
    return this.edited;
  }

  /** Vrai si la carte sera aussi gardée au-delà de la partie. */
  get isSaved(): boolean {
    return this.saved;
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

  /**
   * Prix de la prochaine cellule prise seule : sa famille, son essence et ses
   * pouvoirs. 0 tant qu'aucune famille n'est choisie.
   */
  get brushCost(): number {
    const brush = this.brushAt(0, 0);
    return customCardCost({ id: "", label: "", cells: brush ? [brush] : [] });
  }

  /** Ce qui empêche encore de valider la carte ; vide quand elle est prête. */
  get issues(): ReadonlyArray<CustomCardIssue> {
    return customCardIssues(this.toDraft("", ""));
  }

  /**
   * Ouvre le créateur sur une carte vierge, ou sur le dessin de `edited` :
   * le pinceau prend alors la famille de sa première cellule. La carte n'est
   * gardée au-delà de la partie que si le joueur le demande ensuite.
   */
  open(edited: EditedCard | null = null): void {
    if (this.opened) return;
    this.opened = true;
    this.edited = edited;
    this.saved = false;
    this.familyId = edited?.cells[0]?.familyId ?? null;
    this.essenceId = null;
    this.powerIds.clear();
    this.cellsByKey.clear();
    for (const cell of edited?.cells ?? []) {
      this.cellsByKey.set(`${cell.x}:${cell.y}`, cell);
    }
    this.currentRevision++;
  }

  /** Garder ou non la carte au-delà de la partie. */
  toggleSave(): void {
    if (!this.opened) return;
    this.saved = !this.saved;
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
    if (
      !this.opened ||
      !isInsideCustomCardGrid(x) ||
      !isInsideCustomCardGrid(y)
    )
      return;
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

export const CardCreatorResource = defineResource<CardCreator>("cards.creator");
