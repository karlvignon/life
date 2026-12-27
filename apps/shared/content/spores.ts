import { BehaviorInheritanceScore } from "./behaviors";
import type { CellOrigin } from "./cellOrigins";
import { lineOffsets, starOffsets, type CellOffset } from "./map/grid";
import { byGridKind } from "./map/mapGrid";

/**
 * Spores : ce qu'une plante laisse à sa mort sur des cases libres. Un spore
 * est à l'équipe de la plante qui l'a déposé ; une plante de cette équipe,
 * posée par un joueur, qui devient adulte à côté de lui y fait pousser sa
 * pareille, et le consomme.
 *
 * Toutes les valeurs du mécanisme sont ici : en changer une ne demande de
 * toucher à rien d'autre. Les cases se disent avec la forme de la grille
 * (« devant », « à côté ») : chaque liste se lit pour un type de grille.
 */

/** Longueur de chaque bras de l'étoile où tombent les spores. */
export const SPORE_DROP_RANGE = 3;

/**
 * Cases où une plante dépose ses spores, relatives à elle : un bras vers
 * chaque case à côté d'elle. Une croix sur une grille carrée, une étoile à
 * six branches sur une grille hexagonale.
 */
export const sporeDropOffsetsOf = byGridKind(
  (shape): ReadonlyArray<Readonly<CellOffset>> =>
    starOffsets(shape, SPORE_DROP_RANGE),
);

/** Longueur de la traînée de spores d'une SporeTrail. */
export const SPORE_TRAIL_RANGE = 10;

/**
 * Cases où une SporeTrail dépose ses spores : en ligne devant elle, dans le
 * sens où la carte a été tournée.
 */
export const sporeTrailOffsetsOf = byGridKind(
  (shape): ReadonlyArray<Readonly<CellOffset>> =>
    lineOffsets(shape, SPORE_TRAIL_RANGE),
);

/**
 * Cases « à côté » d'une plante : un spore de son équipe qui s'y trouve germe
 * quand elle devient adulte. Celles qui partagent un bord avec la sienne
 * (`GridShape.adjacentOffsets`) : sur une grille carrée, une case en
 * diagonale n'est pas à côté.
 */
export const sporeGerminationNeighborsOf = byGridKind(
  (shape): ReadonlyArray<Readonly<CellOffset>> => shape.adjacentOffsets,
);

/**
 * Origines des plantes qui font germer un spore en devenant adultes. `card`
 * seule : il faut qu'un joueur ait posé la plante, et celle qui pousse sur un
 * spore ne fait rien germer à son tour. Y ajouter `spore` rouvre la chaîne :
 * une ligne de spores se remonte alors toute seule, d'une plante à la
 * suivante.
 */
export const SPORE_GERMINATING_ORIGINS: ReadonlyArray<CellOrigin> =
  Object.freeze(["card"]);

/**
 * Générations auxquelles le pouvoir Spore se transmet. `NONE` : seule la
 * plante posée par la carte dépose des spores, pas celles qui en naissent.
 */
export const SPORE_POWER_INHERITANCE: number = BehaviorInheritanceScore.NONE;
