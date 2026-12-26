import type { CustomCardDraft } from "../../content/cards/CustomCard";
import { createdCardRefusal, registerCreatedCard } from "../cards/created";
import { addToHand } from "../player/hand";
import type { Command, CommandResult, MatchState } from "../types";

type CreateCardCommand = Extract<Command, { type: "createCard" }>;

/**
 * Crée la carte dessinée par un joueur et la lui met en main. Le dessin est
 * revalidé et son coût recalculé depuis ses cellules. L'identifiant et le nom
 * viennent de la room : le moteur n'en invente pas (R8).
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

  const draft: CustomCardDraft = {
    id: cmd.cardId,
    label: cmd.label,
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
  addToHand(player, draft.id);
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
