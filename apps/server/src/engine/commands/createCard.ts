import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import { createdCardRefusal, registerCreatedCard } from "../cards/created";
import { addOwnCard, isInHand, isOwnCard } from "../player/hand";
import type { Command, CommandResult, MatchState } from "../types";

type CreateCardCommand = Extract<Command, { type: "createCard" }>;

/**
 * Crée la carte dessinée par un joueur et la lui met en main. Le dessin est
 * revalidé et son coût recalculé depuis ses cellules. L'identifiant et le nom
 * viennent de la room : le moteur n'en invente pas (R8).
 *
 * Partie d'une carte de sa main (`editedCardId`), elle la remplace si le
 * joueur l'a créée pendant cette partie, et garde son nom ; d'une carte avec
 * laquelle il est entré, elle s'ajoute en copie et l'originale reste.
 *
 * Le catalogue de la partie se déduit des brouillons que l'état garde.
 */
export function createCard(
  state: MatchState,
  cmd: CreateCardCommand,
): CommandResult {
  // 1. Vérifications : aucune modification de l'état ici.
  const player = state.players.get(cmd.playerId);
  if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };

  const edited = cmd.editedCardId;
  if (edited !== undefined && !isInHand(player, edited)) {
    return { ok: false, code: "CARD_NOT_IN_HAND" };
  }
  const replaced =
    edited !== undefined && isOwnCard(player, edited)
      ? state.cards.created.find(({ id }) => id === edited)
      : undefined;

  const draft: CustomCardDraft = {
    id: cmd.cardId,
    label: replaced?.label ?? cmd.label,
    cells: cmd.cells.map(({ x, y, familyId, essenceId, powerIds }) => ({
      x,
      y,
      familyId,
      ...(essenceId !== undefined && { essenceId }),
      ...(powerIds !== undefined && { powerIds: [...powerIds] }),
    })),
  };
  const refusal = createdCardRefusal(state, draft);
  if (refusal) return { ok: false, code: refusal };

  // 2. Modifications : ne peuvent plus échouer.
  registerCreatedCard(state, draft);
  addOwnCard(player, draft.id, replaced?.id);
  return {
    ok: true,
    events: [
      {
        playerId: player.id,
        type: "cardCreated",
        payload: { commandId: cmd.commandId, cardId: draft.id },
      },
    ],
  };
}
