import { z } from "zod";

/**
 * Champs communs aux messages. Les bornes sont larges : elles écartent un
 * client défectueux, elles ne disent rien des règles du jeu.
 */

/** Choisi par le client, renvoyé avec le sort de sa commande. */
export const CommandId = z.string().min(1).max(64);

/** Identifiant de carte, d'essence, de famille ou de pouvoir. */
export const Identifier = z.string().min(1).max(128);

/** Coordonnée de case : un entier, que la carte bornera. */
export const CellCoordinate = z.int();
