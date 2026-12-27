import type { CardPatternDefinition } from "./Card.type";
import type { EssenceId } from "../essences";
import { toBehaviorInstance } from "../behaviorInstances";
import type { EssenceDefinition } from "../essenceDefinitions";
import { NO_CELL_BEHAVIORS, type PatternCell } from "./Pattern";

/** Essence d'une case ; `undefined` désigne celle de la famille de la carte. */
export type CellEssenceResolver = (
  essenceId: EssenceId | undefined,
) => Readonly<EssenceDefinition>;

/**
 * Motif d'une carte, case par case, relatif à (0, 0) — coin haut-gauche.
 * Résolu une fois depuis la définition, immuable ensuite.
 */
export class GridPattern {
  private readonly cells: ReadonlyArray<PatternCell>;
  private readonly bounds: Readonly<{ width: number; height: number }>;

  constructor(
    definition: CardPatternDefinition,
    essenceOf: CellEssenceResolver,
  ) {
    const { width, height } = definition;
    if (!isPositiveInteger(width) || !isPositiveInteger(height)) {
      throw new RangeError("pattern size must be positive safe integers");
    }
    if (definition.cells.length === 0) {
      throw new RangeError("pattern must contain at least one living cell");
    }

    const visited = new Set<string>();
    this.cells = Object.freeze(
      definition.cells.map(({ x, y, essenceId, behaviors }) => {
        if (
          !Number.isSafeInteger(x) ||
          !Number.isSafeInteger(y) ||
          x < 0 ||
          y < 0 ||
          x >= width ||
          y >= height
        ) {
          throw new RangeError(
            `pattern cell (${x},${y}) is outside its ${width}x${height} grid`,
          );
        }
        const key = `${x}:${y}`;
        if (visited.has(key)) {
          throw new RangeError(`pattern cell (${x},${y}) is declared twice`);
        }
        visited.add(key);
        return Object.freeze({
          x,
          y,
          essence: essenceOf(essenceId),
          behaviors: toCellBehaviors(x, y, behaviors),
        });
      }),
    );
    this.bounds = Object.freeze({ width, height });
  }

  getCells(): ReadonlyArray<PatternCell> {
    return this.cells;
  }

  getBounds(): { width: number; height: number } {
    return { ...this.bounds };
  }
}

function toCellBehaviors(
  x: number,
  y: number,
  definitions: CardPatternDefinition["cells"][number]["behaviors"] = [],
): PatternCell["behaviors"] {
  if (definitions.length === 0) return NO_CELL_BEHAVIORS;
  const behaviors = definitions.map(toBehaviorInstance);
  const ids = new Set(behaviors.map(({ behaviorId }) => behaviorId));
  if (ids.size !== behaviors.length) {
    throw new RangeError(
      `pattern cell (${x},${y}) declares the same behavior twice`,
    );
  }
  return Object.freeze(behaviors);
}

function isPositiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}
