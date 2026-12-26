import { clampAttribute } from "../../content/attributes";
import type { BehaviorInstance } from "../../content/behaviors";
import type { EssenceId } from "../../content/essences";
import { packIndex, type CellIndex } from "../../content/grid";
import { lifeIdOf } from "../../content/lives";
import type { PlayerId } from "../../content/players";
import type { TeamId } from "../../content/teams";

/**
 * Cellule vivante. `lifeId` identifie une vie, pas une case : une cellule qui
 * meurt puis renaît au même endroit en reçoit un nouveau.
 *
 * `life`, `maximumLife` et `reproductionPoints` sont les bases de ses
 * attributs : seul `engine/attributes/` les écrit.
 */
export interface CellState {
  readonly x: number;
  readonly y: number;
  readonly lifeId: string;
  readonly essenceId: EssenceId;
  life: number;
  maximumLife: number;
  reproductionPoints: number;
  playerId: PlayerId;
  teamId: TeamId;
  rotationDegrees: number;
  /** Comportements propres à la cellule ; la liste se remplace, jamais ne se modifie. */
  behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
  readonly bornAtCycle: number;
  /**
   * Vrai tant que ses effets de naissance n'ont pas eu lieu : jusqu'au pas
   * qui suit son apparition, ou jusqu'à sa taille adulte si elle pousse.
   */
  newborn: boolean;
}

/** Ce qu'il faut pour faire naître une cellule. */
export type CellSeed = Omit<CellState, "lifeId" | "bornAtCycle" | "newborn">;

export interface BoardState {
  readonly width: number;
  readonly height: number;
  /** Dernier numéro de vie attribué. */
  lifeSequence: number;
  /**
   * Cellules par index de case (`packIndex`). L'ordre de parcours est celui
   * des naissances : il fait partie des règles (ordre des effets).
   */
  cells: Map<CellIndex, CellState>;
  /** Cases dont la cellule a changé depuis la dernière lecture. */
  touched: Set<CellIndex>;
}

export function createBoard(width: number, height: number): BoardState {
  for (const [label, value] of [
    ["width", width],
    ["height", height],
  ] as const) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new RangeError(`${label} must be a non-negative safe integer`);
    }
  }
  return {
    width,
    height,
    lifeSequence: 0,
    cells: new Map(),
    touched: new Set(),
  };
}

export function isInside(board: BoardState, x: number, y: number): boolean {
  return x >= 0 && x < board.width && y >= 0 && y < board.height;
}

export function indexOf(board: BoardState, x: number, y: number): CellIndex {
  return packIndex(x, y, board.width);
}

/** Cellule de la case, ou undefined si la case est vide ou hors grille. */
export function cellAt(
  board: BoardState,
  x: number,
  y: number,
): CellState | undefined {
  return isInside(board, x, y)
    ? board.cells.get(indexOf(board, x, y))
    : undefined;
}

/** Signale que la cellule de cette case a changé, ou disparu. */
export function touchCell(board: BoardState, cell: Readonly<CellState>): void {
  board.touched.add(indexOf(board, cell.x, cell.y));
}

/**
 * Pourquoi ces données ne font pas une cellule, ou null si elles sont
 * valides : coordonnées entières, attributs dans leurs bornes, vie sous la
 * vie maximale, comportements uniques.
 */
export function cellSeedIssue(seed: Readonly<CellSeed>): string | null {
  if (!Number.isSafeInteger(seed.x) || !Number.isSafeInteger(seed.y)) {
    return "cell coordinates must be safe integers";
  }
  if (!Number.isFinite(seed.rotationDegrees)) {
    return "rotationDegrees must be finite";
  }
  for (const attribute of [
    "life",
    "maximumLife",
    "reproductionPoints",
  ] as const) {
    const value = seed[attribute];
    if (!Number.isFinite(value)) return `${attribute} must be finite`;
    if (clampAttribute(attribute, value) !== value) {
      return `${attribute} is out of bounds`;
    }
  }
  if (seed.life > seed.maximumLife) return "life must not exceed maximumLife";
  for (const [label, value] of [
    ["essenceId", seed.essenceId],
    ["playerId", seed.playerId],
    ["teamId", seed.teamId],
  ] as const) {
    if (!value.trim()) return `${label} must not be empty`;
  }
  return behaviorsIssue(seed.behaviors);
}

/** Pourquoi ces comportements ne peuvent pas être portés ensemble, ou null. */
export function behaviorsIssue(
  behaviors: ReadonlyArray<Readonly<BehaviorInstance>>,
): string | null {
  const ids = new Set<string>();
  for (const behavior of behaviors) {
    if (!behavior.behaviorId.trim() || ids.has(behavior.behaviorId)) {
      return "behavior ids must be unique and non-empty";
    }
    if (
      !Number.isSafeInteger(behavior.inheritanceRemaining) ||
      behavior.inheritanceRemaining < -1
    ) {
      return "invalid behavior inheritance budget";
    }
    ids.add(behavior.behaviorId);
  }
  return null;
}

/**
 * Crée une cellule sans la poser : elle reçoit son `lifeId` ici, dans
 * l'ordre des demandes. Lève une erreur sur des données invalides : une
 * commande les vérifie avant (`cellSeedIssue`).
 */
export function createCell(
  board: BoardState,
  seed: Readonly<CellSeed>,
  cycle: number,
): CellState {
  const issue = cellSeedIssue(seed);
  if (issue) throw new RangeError(issue);
  if (!isInside(board, seed.x, seed.y)) {
    throw new RangeError(`Cell (${seed.x},${seed.y}) is outside the grid`);
  }
  return {
    ...seed,
    lifeId: lifeIdOf(++board.lifeSequence),
    bornAtCycle: cycle,
    newborn: true,
  };
}

/** Pose une cellule créée sur sa case, qui doit être vide. */
export function insertCell(board: BoardState, cell: CellState): void {
  const index = indexOf(board, cell.x, cell.y);
  if (board.cells.has(index)) {
    throw new Error(`Cell (${cell.x},${cell.y}) is already occupied`);
  }
  board.cells.set(index, cell);
  board.touched.add(index);
}

/** Retire la cellule de sa case, si c'est bien elle qui l'occupe. */
export function removeCell(
  board: BoardState,
  cell: Readonly<CellState>,
): boolean {
  const index = indexOf(board, cell.x, cell.y);
  if (board.cells.get(index) !== cell) return false;
  board.cells.delete(index);
  board.touched.add(index);
  return true;
}
