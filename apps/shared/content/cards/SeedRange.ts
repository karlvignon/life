import {
  BehaviorInheritanceScore,
  type CellBehaviorDefinition,
  type CellModifiersBehaviorDefinition,
} from "../behaviors";

/** Comportement d'une carte qui ouvre une portée de semis autour de ses cellules. */
export type SeedRangeBehavior = CellModifiersBehaviorDefinition;

const SEED_RANGE_BEHAVIORS = new Map<number, SeedRangeBehavior>();

/**
 * Portée de semis de `value` cases : un modificateur inné sur l'attribut
 * `seedRange`, transmis sans limite aux descendantes. Une cellule sème dès
 * que sa portée courante atteint 1 ; une portée de 0 ne sème pas.
 *
 * Une même valeur donne toujours le même comportement : son identifiant
 * suffit à le retrouver dans le catalogue.
 */
export function seedRangeBehavior(value: number): SeedRangeBehavior {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError("seed range must be a non-negative integer");
  }
  let behavior = SEED_RANGE_BEHAVIORS.get(value);
  if (!behavior) {
    behavior = Object.freeze({
      kind: "cell.modifiers" as const,
      id: `seed-range:${value}`,
      inheritableScore: BehaviorInheritanceScore.INFINITE,
      modifiers: Object.freeze([
        Object.freeze({
          attribute: "seedRange" as const,
          operation: "add" as const,
          value,
        }),
      ]),
    });
    SEED_RANGE_BEHAVIORS.set(value, behavior);
  }
  return behavior;
}

/**
 * Portée de semis que ces comportements donnent à une cellule adulte, ou
 * `null` s'ils n'en ouvrent aucune. Seuls les ajouts sont déclarés par une
 * carte : la valeur est exacte tant qu'aucun effet ne s'y ajoute en jeu.
 */
export function declaredSeedRange(
  behaviors: ReadonlyArray<Readonly<CellBehaviorDefinition>> = [],
): number | null {
  let range: number | null = null;
  for (const behavior of behaviors) {
    if (behavior.kind !== "cell.modifiers") continue;
    for (const modifier of behavior.modifiers) {
      if (modifier.attribute === "seedRange" && modifier.operation === "add") {
        range = (range ?? 0) + modifier.value;
      }
    }
  }
  return range;
}

/** Portée de semis ouverte par une carte de départ (Spawn, START). */
export const STARTING_SEED_RANGE_VALUE = 4;

/** Portée de semis des cellules que pose une carte de champignon. */
export const MUSHROOM_SEED_RANGE_VALUE = 1;
