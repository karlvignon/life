import type { BehaviorInstance } from "@/shared/content/behaviors";
import { projectCard } from "@/shared/content/cards/CardPlacement";
import {
  cellSeedIssue,
  createCell,
  gridOf,
  indexOf,
  insertCell,
  type CellSeed,
} from "../board/board";
import { freeTargets, placementIssue } from "../board/placement";
import { hasBlindSeeding, seedCoverage } from "../cards/seeding";
import { matchContent } from "../content";
import { isInHand, removeFromHand } from "../player/hand";
import { canAfford, spendStamina } from "../player/stamina";
import type { Command, CommandResult, MatchState } from "../types";

type PlayCardCommand = Extract<Command, { type: "playCard" }>;

/**
 * Joue une carte, ou rien du tout. Rien de la commande n'est cru : la main,
 * le coût et l'équipe se lisent dans l'état, le motif dans le catalogue de la
 * partie.
 *
 * Ordre des refus : la possession, l'orientation, la règle de pose, puis le
 * paiement. Un refus dit d'abord pourquoi le motif ne tient pas.
 *
 * Une carte ne se joue jamais sur une cellule vivante. Un motif qui en
 * recouvre ne pose que sa différence : ses cases vides reçoivent une cellule,
 * les autres restent comme elles sont. Seules les cases posées comptent pour
 * la portée de semis ; la carte coûte son prix entier, quel que soit le
 * nombre de cellules posées. Un motif sans aucune case vide est refusé.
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
  const grid = gridOf(board);
  if (!grid.rotations.includes(cmd.rotation)) {
    return { ok: false, code: "ROTATION_INVALID" };
  }
  const projection = projectCard(
    grid,
    card,
    { x: cmd.x, y: cmd.y },
    cmd.rotation,
  );

  const issue = placementIssue(board, projection.cells);
  if (issue) return { ok: false, code: issue };
  // Ce que la carte pose : les cases du motif qui sont vides.
  const seeds = freeTargets(board, projection.cells).map(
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
      origin: "card",
    }),
  );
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
    insertCell(board, createCell(board, seed, state.clock.cycle));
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
