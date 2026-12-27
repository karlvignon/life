import type { ModifiableAttributeId } from "@/shared/content/attributes";
import type { PickupKind } from "@/shared/content/loots";
import type { ModifierOperation } from "@/shared/content/modifiers";
import type { Message } from "../../Core/I18n/Message";

export interface TileInfoModifierView {
  /** Nom donné par l'effet qui l'a posé ; null pour un modificateur inné. */
  readonly name: Message | null;
  readonly attribute: ModifiableAttributeId;
  readonly operation: ModifierOperation;
  readonly value: number;
  /** Nom de l'essence qui l'a posé. */
  readonly sourceName: Message;
  readonly sourceX: number;
  readonly sourceY: number;
  /** Cycles pendant lesquels il agit encore, celui-ci compris ; null : sans échéance. */
  readonly remainingCycles: number | null;
}

/** Capture d'une cellule capturable (`cell.capturable`). */
export interface TileInfoCaptureView {
  /** Cycles de suite déjà tenus par celui qui remplit la condition. */
  readonly cycles: number;
  /** Cycles de suite qu'il faut tenir. */
  readonly required: number;
  /** Joueur qui remplit la condition ; null : personne en ce moment. */
  readonly playerId: string | null;
}

/** Attente d'une tête de course (`cell.waypoint-runner`) avant de faire naître. */
export interface TileInfoRunnerView {
  /** Cycles déjà attendus depuis sa naissance, plafonnés à `required`. */
  readonly waited: number;
  /** Cycles qu'il faut avoir attendus. */
  readonly required: number;
}

export interface TileInfoCellView {
  readonly essenceName: Message;
  readonly essenceColor: number;
  readonly life: number;
  readonly maximumLife: number;
  /** null pour une cellule que personne ne tient. */
  readonly playerId: string | null;
  /** null pour une cellule qui ne se capture pas. */
  readonly capture: Readonly<TileInfoCaptureView> | null;
  /** null pour une cellule qui n'est la tête d'aucune course. */
  readonly runner: Readonly<TileInfoRunnerView> | null;
}

/** Données prêtes à afficher pour la case survolée. */
export interface TileInfoView {
  readonly x: number;
  readonly y: number;
  /** null pour une case vide. */
  readonly cell: Readonly<TileInfoCellView> | null;
  /** Type du pickup posé sur la case ; null si elle n'en porte pas. */
  readonly pickup: PickupKind | null;
  readonly modifiers: ReadonlyArray<Readonly<TileInfoModifierView>>;
}
