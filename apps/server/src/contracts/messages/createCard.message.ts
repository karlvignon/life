import { z } from "zod";
import { CellCoordinate, CommandId, Identifier } from "./fields";

/** Bornes de forme, au large de ce que la grille de création permet. */
export const CREATE_CARD_MAX_CELLS = 64;
export const CREATE_CARD_MAX_CELL_POWERS = 16;

const CardCellDto = z.object({
  x: CellCoordinate,
  y: CellCoordinate,
  familyId: Identifier,
  /** Absente : l'essence type de la famille. */
  essenceId: Identifier.optional(),
  powerIds: z.array(Identifier).max(CREATE_CARD_MAX_CELL_POWERS).optional(),
});

/**
 * Créer la carte que le joueur a dessinée. Ni identifiant ni coût : le
 * serveur les fixe.
 */
export const CreateCardDto = z.object({
  commandId: CommandId,
  cells: z.array(CardCellDto).max(CREATE_CARD_MAX_CELLS),
  /**
   * Carte de sa main dont ce dessin est parti. Créée par lui pendant la
   * partie, la nouvelle prend sa place ; sinon elle s'ajoute, en copie.
   */
  editedCardId: Identifier.optional(),
  /** Garder aussi la carte pour son compte, au-delà de cette partie. */
  save: z.boolean().optional(),
});
export type CreateCardDto = z.infer<typeof CreateCardDto>;
