import { NO_INHERITANCE } from "../behaviors";

/**
 * Générations auxquelles se transmettent les pouvoirs qui permettent de
 * nouvelles naissances. Chacune se change ici. Sans limite (-1), une colonie
 * qui en porte un ne s'arrêterait jamais.
 */
export const DUPLICATION_GENERATIONS: number = 2;

/** Chaque génération de plus multiplie la place que prend une colonie. */
export const VITALITY_GENERATIONS: number = NO_INHERITANCE;
