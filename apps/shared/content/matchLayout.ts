import type { CellOffset, GridBounds, MapGrid } from "./map/grid";
import { PICKUP_KINDS, type PickupKind, type PickupLayout } from "./loots";
import type { PlayerId } from "./players";

/**
 * Disposition de départ d'une partie : où vont ses fixtures (le spawn de
 * chaque joueur, les sacred-trees) et ses pickups. Le moteur ne tire aucun aléa et ne
 * choisit aucune case : il reçoit une disposition toute faite (`MatchLayout`)
 * de qui lance la partie.
 */

/** Ce qu'une fonction de positionnement reçoit pour choisir ses cases. */
export interface PlacementRequest {
  /** Nombre de cases à choisir. */
  readonly count: number;
  /** La carte : ses dimensions, et ce qui s'y mesure (`distance`). */
  readonly grid: MapGrid;
  /** Cases déjà prises par les fixtures posées avant celles-ci. */
  readonly taken: ReadonlyArray<Readonly<CellOffset>>;
  /** Aléa de la partie, dans [0, 1[ : fourni par l'appelant. */
  readonly random: () => number;
  // La carte (son relief, ses zones) s'ajoutera ici quand il y en aura une.
}

/**
 * Fonction de positionnement : choisit `count` cases libres et distinctes
 * dans la grille. C'est elle qu'un lobby injecte (`fixtureSetupOf`) pour
 * décider d'où partent les joueurs et où poussent les sacred-trees.
 */
export type FixturePlacement = (
  request: PlacementRequest,
) => ReadonlyArray<Readonly<CellOffset>>;

/** Ce qu'un lobby pose au lancement, et comment il choisit les cases. */
export interface FixtureSetup {
  /** Un spawn par joueur. */
  readonly spawns: { readonly place: FixturePlacement };
  readonly sacredTrees: {
    readonly count: number;
    readonly place: FixturePlacement;
  };
  /** Pickups du lancement ; absent : la partie n'en a jamais. */
  readonly pickups?: {
    readonly counts: Readonly<Record<PickupKind, number>>;
    readonly place: FixturePlacement;
  };
}

/** Disposition de départ, décidée : ce que le moteur pose. Donnée seule. */
export interface MatchLayout {
  readonly spawns: ReadonlyArray<{
    readonly playerId: PlayerId;
    readonly x: number;
    readonly y: number;
  }>;
  readonly sacredTrees: ReadonlyArray<Readonly<CellOffset>>;
  /** Absent : la partie n'a aucun pickup, et il n'en apparaît pas. */
  readonly pickups?: PickupLayout;
}

export interface ScatterOptions {
  /** Cases laissées libres le long de chaque bord. */
  readonly margin: number;
  /**
   * Écart voulu entre deux cases choisies, et avec celles déjà prises
   * (`MapGrid.distance`). Il se réduit de lui-même si la grille est trop
   * petite.
   */
  readonly spacing: number;
}

/** Tirages tentés pour une case avant de réduire l'écart exigé. */
const SCATTER_ATTEMPTS = 64;

/**
 * Positionnement au hasard : des cases tirées dans la grille, loin des bords
 * et écartées les unes des autres. Quand l'écart voulu ne tient pas (petite
 * grille, beaucoup de cases), il se réduit jusqu'à ce que toutes soient
 * posées ; en dernier recours la marge tombe aussi. Lève une erreur si la
 * grille n'a pas assez de cases libres.
 */
export function scatterPlacement({
  margin,
  spacing,
}: ScatterOptions): FixturePlacement {
  for (const [label, value] of [
    ["margin", margin],
    ["spacing", spacing],
  ] as const) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new RangeError(`${label} must be a non-negative integer`);
    }
  }
  return ({ count, grid, taken, random }) => {
    if (!Number.isSafeInteger(count) || count < 0) {
      throw new RangeError("count must be a non-negative integer");
    }
    const placed: CellOffset[] = [];
    const others = [...taken];
    const draw = (
      area: Readonly<Area>,
      distance: number,
    ): CellOffset | null => {
      for (let attempt = 0; attempt < SCATTER_ATTEMPTS; attempt += 1) {
        const candidate = {
          x: area.x + Math.floor(random() * area.width),
          y: area.y + Math.floor(random() * area.height),
        };
        if (isApart(grid, candidate, others, distance)) return candidate;
      }
      return null;
    };

    const inner = areaWithin(grid, margin);
    while (placed.length < count) {
      let chosen: CellOffset | null = null;
      // Une case distincte des autres (écart 1) est le minimum exigé.
      for (let distance = Math.max(1, spacing); !chosen && distance >= 1;) {
        chosen = inner ? draw(inner, distance) : null;
        distance -= 1;
      }
      // L'aléa n'a rien trouvé : la première case libre, marge comprise.
      chosen ??= firstFree(grid, others, inner) ?? firstFree(grid, others);
      if (!chosen) {
        throw new RangeError("the grid has no free cell left for a fixture");
      }
      placed.push(chosen);
      others.push(chosen);
    }
    return placed;
  };
}

/**
 * Positionnement écrit d'avance : ces cases, dans cet ordre. Pour une carte
 * dont la disposition ne se tire pas au hasard. Lève une erreur si on lui en
 * demande plus qu'elle n'en a.
 */
export function fixedPlacement(
  cells: ReadonlyArray<Readonly<CellOffset>>,
): FixturePlacement {
  return ({ count }) => {
    if (count > cells.length) {
      throw new RangeError(
        `a fixed placement has ${cells.length} cells, ${count} asked`,
      );
    }
    return cells.slice(0, count).map(({ x, y }) => ({ x, y }));
  };
}

/**
 * Disposition de départ d'une partie : les spawns d'abord, un par joueur
 * dans l'ordre donné, puis les sacred-trees, qui évitent les spawns, puis
 * les pickups, qui évitent les deux.
 */
export function planMatchLayout(
  setup: FixtureSetup,
  request: {
    readonly grid: MapGrid;
    /** Joueurs de la partie, dans l'ordre des places. */
    readonly playerIds: ReadonlyArray<PlayerId>;
    readonly random: () => number;
  },
): MatchLayout {
  const { grid, playerIds, random } = request;
  const spawns = pick(setup.spawns.place, {
    count: playerIds.length,
    grid,
    taken: [],
    random,
  });
  const sacredTrees = pick(setup.sacredTrees.place, {
    count: setup.sacredTrees.count,
    grid,
    taken: spawns,
    random,
  });
  return {
    spawns: playerIds.map((playerId, index) => ({
      playerId,
      x: spawns[index]!.x,
      y: spawns[index]!.y,
    })),
    sacredTrees: sacredTrees.map(({ x, y }) => ({ x, y })),
    ...(setup.pickups && {
      pickups: planPickups(setup.pickups, {
        grid,
        taken: [...spawns, ...sacredTrees],
        random,
      }),
    }),
  };
}

/** Graines possibles : les entiers positifs sur 31 bits. */
const SEED_RANGE = 2 ** 31;

function planPickups(
  { counts, place }: NonNullable<FixtureSetup["pickups"]>,
  request: Omit<PlacementRequest, "count">,
): PickupLayout {
  const kinds = PICKUP_KINDS.flatMap((kind) =>
    Array.from({ length: counts[kind] }, () => kind),
  );
  const cells = pick(place, { ...request, count: kinds.length });
  return {
    sites: cells.map(({ x, y }, index) => ({ x, y, kind: kinds[index]! })),
    seed: Math.floor(request.random() * SEED_RANGE),
  };
}

/**
 * Appelle une fonction de positionnement et vérifie ce qu'elle rend : elle
 * est injectée, donc pas forcément juste. Une disposition fausse échoue ici,
 * au lancement, avec la raison.
 */
function pick(
  place: FixturePlacement,
  request: PlacementRequest,
): ReadonlyArray<Readonly<CellOffset>> {
  const cells = place(request);
  if (cells.length !== request.count) {
    throw new RangeError(
      `a placement returned ${cells.length} cells, ${request.count} expected`,
    );
  }
  const seen = new Set(request.taken.map(keyOf));
  for (const cell of cells) {
    if (
      !Number.isSafeInteger(cell.x) ||
      !Number.isSafeInteger(cell.y) ||
      !request.grid.contains(cell.x, cell.y)
    ) {
      throw new RangeError(
        `a placement chose (${cell.x},${cell.y}), outside the grid`,
      );
    }
    if (seen.has(keyOf(cell))) {
      throw new RangeError(
        `a placement chose (${cell.x},${cell.y}), which is already taken`,
      );
    }
    seen.add(keyOf(cell));
  }
  return cells;
}

interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** La grille moins sa marge, ou null s'il n'en reste rien. */
function areaWithin(grid: GridBounds, margin: number): Area | null {
  const width = grid.width - 2 * margin;
  const height = grid.height - 2 * margin;
  return width > 0 && height > 0
    ? { x: margin, y: margin, width, height }
    : null;
}

/** Vrai si la case est à `distance` au moins de chacune des autres. */
function isApart(
  grid: MapGrid,
  cell: Readonly<CellOffset>,
  others: ReadonlyArray<Readonly<CellOffset>>,
  distance: number,
): boolean {
  return others.every((other) => grid.distance(other, cell) >= distance);
}

/** Première case libre, ligne par ligne, dans la zone ou dans toute la grille. */
function firstFree(
  grid: GridBounds,
  others: ReadonlyArray<Readonly<CellOffset>>,
  area: Area | null = { x: 0, y: 0, width: grid.width, height: grid.height },
): CellOffset | null {
  if (!area) return null;
  const taken = new Set(others.map(keyOf));
  for (let y = area.y; y < area.y + area.height; y += 1) {
    for (let x = area.x; x < area.x + area.width; x += 1) {
      if (!taken.has(keyOf({ x, y }))) return { x, y };
    }
  }
  return null;
}

function keyOf({ x, y }: Readonly<CellOffset>): string {
  return `${x},${y}`;
}
