import { MUSHROOM_SPROUT_REPRODUCTION_POINTS } from "../../essences";
import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { seedRangeBehavior } from "../SeedRange";

/**
 * Deux pousses l'une derrière l'autre, tournées vers la case libre devant
 * elles : la paire est alignée sur le « devant » de sa grille
 * (`GridShape.forward`), sans quoi elle n'avance pas. En cases carrées, le
 * devant est le nord : la paire est verticale. En cases hexagonales, c'est le
 * nord-est : la paire suit la diagonale montante du cadre.
 */
export const MUSHROOM_SPROUT_CARD = Object.freeze({
  id: "mushroom:mushroom-sprout",
  familyId: "mushroom",
  patterns: Object.freeze({
    square: cardPattern("x=3;y=3;cells=000010010", "mushroom-sprout"),
    hex: cardPattern("x=3;y=3;cells=000010100", "mushroom-sprout"),
  }),
  label: "Sprout",
  rulesText: `Pose 2 pousses. Chaque paire alignée prolonge la pousse d’une cellule, avec ${MUSHROOM_SPROUT_REPRODUCTION_POINTS} de reproductibilité.`,
  behaviors: Object.freeze([seedRangeBehavior(3)]),
}) satisfies CardDefinition;
