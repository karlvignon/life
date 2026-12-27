import type { GridKind } from "../map/grid";
import type {
  CardDefinition,
  CardPatternDefinition,
  CardRulesText,
} from "./Card.type";

/**
 * Le motif de la carte pour ce type de grille, ou undefined si elle n'y est
 * pas jouable. À défaut de motif dessiné pour ce type, un motif d'une seule
 * cellule dessiné pour un autre convient : une cellule seule se pose de la
 * même façon sur toute grille.
 */
export function cardPatternOf(
  definition: Readonly<CardDefinition>,
  gridKind: GridKind,
): CardPatternDefinition | undefined {
  const patterns = definition.patterns;
  if (!patterns) return undefined;
  return (
    patterns[gridKind] ??
    Object.values(patterns).find(({ cells }) => cells.length === 1)
  );
}

/**
 * Vrai si la carte se joue sur ce type de grille. Une carte qui suit la forme
 * de naissance de sa famille se joue partout : la forme a un dessin par type.
 */
export function isCardPlayableOn(
  definition: Readonly<CardDefinition>,
  gridKind: GridKind,
): boolean {
  return (
    definition.followsBirthShape === true ||
    cardPatternOf(definition, gridKind) !== undefined
  );
}

/** Le texte de règle écrit pour ce type de grille, s'il y en a un. */
export function rulesTextOf(
  text: CardRulesText | undefined,
  gridKind: GridKind,
): string | undefined {
  return typeof text === "string" ? text : text?.[gridKind];
}
