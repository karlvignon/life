import type { BehaviorInstance } from "../../content/behaviors";
import { projectCard } from "../../content/cards/CardPlacement";
import {
  cellSeedIssue,
  createCell,
  indexOf,
  insertCell,
  touchCell,
  type CellSeed,
} from "../board/board";
import { placementIssue } from "../board/placement";
import { hasBlindSeeding, seedCoverage } from "../cards/seeding";
import { matchContent } from "../content";
import { isInHand, removeFromHand } from "../player/hand";
import { canAfford, spendStamina } from "../player/stamina";
import type { Command, CommandResult, MatchState } from "../types";

type PlayCardCommand = Extract<Command, { type: "playCard" }>;

/**
 * Joue une carte, en entier ou pas du tout. Rien de la commande n'est cru :
 * la main, le coût et l'équipe se lisent dans l'état, le motif dans le
 * catalogue de la partie.
 *
 * Ordre des refus : la possession, la règle de pose, puis le paiement. Un
 * refus dit d'abord pourquoi le motif ne tient pas.
 *
 * Une case vide reçoit une cellule ; une case déjà vivante de la même essence
 * change de propriétaire, d'orientation et de comportements.
 */
export function playCard(
  state: MatchState,
  cmd: PlayCardCommand,
): CommandResult {
  // 1. Vérifications : aucune modification de l'état ici.
  const player = state.players.get(cmd.playerId);
  if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
  if (!isInHand(player, cmd.cardId)) {
    return { ok: false, code: "CARD_NOT_IN_HAND" };
  }
  const card = matchContent(state).cards.getCard(cmd.cardId);
  if (!card) return { ok: false, code: "CARD_UNKNOWN" };

  const { board } = state;
  const projection = projectCard(card, { x: cmd.x, y: cmd.y }, cmd.rotation);
  const seeds = projection.cells.map(
    ({ x, y, essence, behaviors }): CellSeed => ({
      x,
      y,
      essenceId: essence.id,
      life: essence.initialState.life,
      maximumLife: essence.initialState.maximumLife,
      reproductionPoints: essence.initialState.reproductionPoints,
      playerId: player.id,
      teamId: player.teamId,
      rotationDegrees: projection.rotation,
      behaviors: mergeBehaviors(projection.behaviors, behaviors),
    }),
  );

  const issue = placementIssue(board, seeds);
  if (issue) return { ok: false, code: issue };
  if (!hasBlindSeeding(projection.behaviors)) {
    const coverage = seedCoverage(state, player.teamId);
    if (!seeds.every(({ x, y }) => coverage.has(indexOf(board, x, y)))) {
      return { ok: false, code: "OUT_OF_SEED_RANGE" };
    }
  }

  const cost = state.cards.rules.staminaCostsDisabled ? 0 : card.staminaCost;
  if (!canAfford(player, cost)) {
    return { ok: false, code: "NOT_ENOUGH_STAMINA" };
  }
  if (seeds.some((seed) => cellSeedIssue(seed) !== null)) {
    return { ok: false, code: "PLACEMENT_INVALID" };
  }

  // 2. Modifications : ne peuvent plus échouer.
  for (const seed of seeds) {
    const occupant = board.cells.get(indexOf(board, seed.x, seed.y));
    if (!occupant) {
      insertCell(board, createCell(board, seed, state.clock.cycle));
      continue;
    }
    // Elle garde son identité, son âge et ses attributs.
    occupant.playerId = seed.playerId;
    occupant.teamId = seed.teamId;
    occupant.rotationDegrees = seed.rotationDegrees;
    occupant.behaviors = seed.behaviors;
    touchCell(board, occupant);
  }
  spendStamina(player, cost);
  // Carte à usage unique : elle quitte la main une fois posée.
  if (card.consumable) removeFromHand(player, card.id);

  return {
    ok: true,
    events: [
      {
        playerId: player.id,
        type: "cardPlayed",
        payload: { commandId: cmd.commandId, cardId: card.id },
      },
    ],
  };
}

/**
 * Comportements d'une cellule posée : ceux de la carte, puis les siens, qui
 * remplacent celui de même identifiant.
 */
function mergeBehaviors(
  card: ReadonlyArray<Readonly<BehaviorInstance>>,
  own: ReadonlyArray<Readonly<BehaviorInstance>>,
): ReadonlyArray<Readonly<BehaviorInstance>> {
  if (own.length === 0) return card;
  const overridden = new Set(own.map(({ behaviorId }) => behaviorId));
  return [
    ...card.filter(({ behaviorId }) => !overridden.has(behaviorId)),
    ...own,
  ];
}
