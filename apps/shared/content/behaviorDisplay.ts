/**
 * Ce qu'un comportement montre au joueur : une icône et une couleur. Le
 * contenu nomme l'icône par ce qu'elle représente ; chaque affichage choisit
 * le dessin qui répond à ce nom. Rien ici ne connaît de bibliothèque d'icônes.
 */

/**
 * Les icônes que le contenu peut demander. Ajouter un nom oblige chaque
 * affichage qui montre les comportements à lui donner un dessin.
 */
export const BEHAVIOR_ICON_IDS = [
  "skull",
  "blast",
  "thorns",
  "twins",
  "heal",
  "vigor",
  "shield",
  "mute",
  "spore",
] as const;

export type BehaviorIconId = (typeof BEHAVIOR_ICON_IDS)[number];

export interface BehaviorDisplay {
  readonly icon: BehaviorIconId;
  /** Couleur 0xRRGGBB, comme celle d'une essence. */
  readonly color: number;
}

const MAXIMUM_COLOR = 0xffffff;

export function isBehaviorIconId(value: unknown): value is BehaviorIconId {
  return (BEHAVIOR_ICON_IDS as ReadonlyArray<unknown>).includes(value);
}

export function validateBehaviorDisplay({
  icon,
  color,
}: Readonly<BehaviorDisplay>): void {
  if (!isBehaviorIconId(icon)) {
    throw new RangeError(`unknown behavior icon: ${String(icon)}`);
  }
  if (!Number.isSafeInteger(color) || color < 0 || color > MAXIMUM_COLOR) {
    throw new RangeError("behavior color must be an integer in 0..0xffffff");
  }
}
