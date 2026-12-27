import { clampAttribute } from "@/shared/content/attributes";
import type { BehaviorInstance } from "@/shared/content/behaviors";
import type { CellOrigin } from "@/shared/content/cellOrigins";
import type { EssenceId } from "@/shared/content/essences";
import {
  isInBounds,
  packIndex,
  type CellIndex,
  type GridKind,
  type MapGrid,
} from "@/shared/content/map/grid";
import { createMapGrid, DEFAULT_GRID_KIND } from "@/shared/content/map/mapGrid";
import { lifeIdOf } from "@/shared/content/lives";
import type { PlayerId } from "@/shared/content/players";
import type { TeamId } from "@/shared/content/teams";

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
  /** Comportements propres à la cellule ; la liste se remplace, jamais ne se modifie. */
  behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
  /**
   * Comportements perdus en se déclenchant (`removeOnCast`) : ils n'agissent
   * plus, mais se transmettent encore (`heritageOf`). Absent tant qu'elle n'en
   * a perdu aucun.
   */
  bequest?: ReadonlyArray<Readonly<BehaviorInstance>>;
  readonly bornAtCycle: number;
  /** Ce qui l'a fait naître : elle ne le perd pas en changeant de mains. */
  readonly origin: CellOrigin;
  /**
   * Vrai tant que ses effets de naissance n'ont pas eu lieu : jusqu'au pas
   * qui suit son apparition, ou jusqu'à sa taille adulte si elle pousse.
   */
  newborn: boolean;
  /**
   * Vrai tant que ses effets d'apparition n'ont pas eu lieu : jusqu'à la
   * première règle de vie qui la trouve sur la carte, qu'elle pousse ou non.
   */
  appearing: boolean;
}

/**
 * Spore posé sur une case libre, à l'équipe de la plante qui l'a déposé. Il
 * n'a ni vie ni comportement : il attend qu'une plante de son équipe le
 * fasse germer, ou qu'une cellule prenne sa case.
 */
export interface SporeState {
  readonly playerId: PlayerId;
  readonly teamId: TeamId;
}

/** Ce qu'il faut pour faire naître une cellule. */
export type CellSeed = Omit<
  CellState,
  "lifeId" | "bornAtCycle" | "newborn" | "appearing" | "bequest"
>;

export interface BoardState {
  readonly width: number;
  readonly height: number;
  /** Forme des cases : la grille du plateau s'en déduit (`gridOf`). */
  readonly kind: GridKind;
  /** Dernier numéro de vie attribué. */
  lifeSequence: number;
  /**
   * Cellules par index de case (`packIndex`). L'ordre de parcours est celui
   * des naissances : il fait partie des règles (ordre des effets).
   */
  cells: Map<CellIndex, CellState>;
  /** Cases dont la cellule a changé depuis la dernière lecture. */
  touched: Set<CellIndex>;
  /**
   * Spores par index de case. Une case porte une cellule ou un spore, jamais
   * les deux : `insertCell` et `dropSpore` tiennent cet invariant.
   */
  spores: Map<CellIndex, SporeState>;
  /** Cases dont le spore est apparu ou a disparu depuis la dernière lecture. */
  touchedSpores: Set<CellIndex>;
  /**
   * Le waypoint de chaque joueur qui en a posé un (`board/waypoints.ts`) :
   * la case qu'il désigne comme cible à ce qui, sur la carte, en suit une.
   */
  waypoints: Map<PlayerId, WaypointState>;
  /** Dernier numéro de pose attribué à un waypoint. */
  waypointRevision: number;
}

/**
 * Le waypoint d'un joueur : une case de la carte, libre ou non. Les autres
 * joueurs ne le voient pas.
 */
export interface WaypointState {
  readonly index: CellIndex;
  /**
   * Numéro de sa pose, différent à chaque fois qu'il est posé ou déplacé :
   * ce qui le suit sait qu'il a changé sans avoir à retenir où il était.
   */
  readonly revision: number;
}

export function createBoard(
  width: number,
  height: number,
  kind: GridKind = DEFAULT_GRID_KIND,
): BoardState {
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
    kind,
    lifeSequence: 0,
    cells: new Map(),
    touched: new Set(),
    spores: new Map(),
    touchedSpores: new Set(),
    waypoints: new Map(),
    waypointRevision: 0,
  };
}

const grids = new WeakMap<BoardState, MapGrid>();

/**
 * La grille du plateau : ce par quoi passe tout calcul qui dépend de la forme
 * des cases (voisines, distance, portée, case atteinte par un
 * décalage). Fonction pure de l'état, mémorisée par plateau : l'état reste
 * une donnée, et un plateau recopié retrouve la même grille.
 */
export function gridOf(board: BoardState): MapGrid {
  let grid = grids.get(board);
  if (!grid) {
    grid = createMapGrid(board.kind, board);
    grids.set(board, grid);
  }
  return grid;
}

export function isInside(board: BoardState, x: number, y: number): boolean {
  return isInBounds(x, y, board);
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
 * Ce qu'une cellule transmet : ce qu'elle porte, et ce qu'elle a perdu en le
 * déclenchant. Un comportement reçu de nouveau depuis compte une seule fois.
 */
export function heritageOf({
  behaviors,
  bequest,
}: Readonly<Pick<CellState, "behaviors" | "bequest">>): ReadonlyArray<
  Readonly<BehaviorInstance>
> {
  if (!bequest) return behaviors;
  const carried = new Set(behaviors.map(({ behaviorId }) => behaviorId));
  return [
    ...behaviors,
    ...bequest.filter(({ behaviorId }) => !carried.has(behaviorId)),
  ];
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
    appearing: true,
  };
}

/**
 * Pose une cellule créée sur sa case, qui doit être vide. Le spore qui s'y
 * trouvait disparaît, quelle que soit son équipe.
 */
export function insertCell(board: BoardState, cell: CellState): void {
  const index = indexOf(board, cell.x, cell.y);
  if (board.cells.has(index)) {
    throw new Error(`Cell (${cell.x},${cell.y}) is already occupied`);
  }
  board.cells.set(index, cell);
  board.touched.add(index);
  removeSpore(board, index);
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

/** Spore de la case, ou undefined si elle n'en porte pas ou est hors grille. */
export function sporeAt(
  board: BoardState,
  x: number,
  y: number,
): SporeState | undefined {
  return isInside(board, x, y)
    ? board.spores.get(indexOf(board, x, y))
    : undefined;
}

/**
 * Dépose un spore sur la case, si elle est dans la grille et sans cellule.
 * Un spore déjà là est remplacé : le dernier déposé l'emporte. Retourne vrai
 * si la case porte maintenant ce spore.
 */
export function dropSpore(
  board: BoardState,
  x: number,
  y: number,
  owner: Readonly<SporeState>,
): boolean {
  if (!isInside(board, x, y)) return false;
  const index = indexOf(board, x, y);
  if (board.cells.has(index)) return false;
  const current = board.spores.get(index);
  if (current?.playerId === owner.playerId && current.teamId === owner.teamId) {
    return true;
  }
  board.spores.set(index, { playerId: owner.playerId, teamId: owner.teamId });
  board.touchedSpores.add(index);
  return true;
}

/** Retire le spore de la case ; retourne faux si elle n'en portait pas. */
export function removeSpore(board: BoardState, index: CellIndex): boolean {
  if (!board.spores.delete(index)) return false;
  board.touchedSpores.add(index);
  return true;
}

/** Plus aucun spore sur le plateau. */
export function clearSpores(board: BoardState): void {
  for (const index of board.spores.keys()) board.touchedSpores.add(index);
  board.spores.clear();
}
