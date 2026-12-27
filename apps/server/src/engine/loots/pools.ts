import type { CardId, EssenceFamilyId } from "@/shared/content/cards/Card.type";
import { LOOT_CAPACITY_ODDS, type Loot } from "@/shared/content/loots";
import type { PlayerId } from "@/shared/content/players";
import { matchContent } from "../content";
import { dealCardCopy } from "../cards/copies";
import { addToHand, isInHand } from "../player/hand";
import type { PlayerState } from "../player/player";
import type { MatchState } from "../types";
import { drawIndex, lootPoolOf } from "./loots";

/**
 * Ajoute un loot au LootPool d'un joueur : c'est par là qu'un évènement de
 * la partie en donne. La carte doit être à usage unique et se jouer sur la
 * grille de la partie. Un même loot peut y être plusieurs fois.
 */
export function addLoot(
  state: MatchState,
  playerId: PlayerId,
  cardId: CardId,
): void {
  if (!state.players.has(playerId)) {
    throw new RangeError(`Unknown player: ${playerId}`);
  }
  const card = matchContent(state).cards.getCard(cardId);
  if (!card) throw new RangeError(`Unknown loot card: ${cardId}`);
  if (!card.consumable) {
    throw new RangeError(`Loot card ${cardId} is not consumable`);
  }
  const { pools } = state.loots;
  pools.set(playerId, [...lootPoolOf(state.loots, playerId), { cardId }]);
}

/** LootPool de départ d'une partie : ses cartes de loot, une fois chacune. */
export function defaultLootCards(state: MatchState): ReadonlyArray<CardId> {
  return matchContent(state)
    .cards.cards.filter(({ loot }) => loot)
    .map(({ id }) => id);
}

/**
 * Familles dont vient un loot : celles qui acceptent le pouvoir de sa carte,
 * ou celle de la carte si elle n'en donne pas.
 */
function lootFamiliesOf(
  state: MatchState,
  { cardId }: Loot,
): ReadonlyArray<EssenceFamilyId> {
  const card = matchContent(state).cards.getCard(cardId);
  if (!card) return [];
  return card.graft?.power.familyIds ?? [card.familyId];
}

function isBehaviorCard(state: MatchState, { cardId }: Loot): boolean {
  return Boolean(matchContent(state).cards.getCard(cardId)?.graft);
}

/** Tire la capacité d'un loot, selon `LOOT_CAPACITY_ODDS`. */
export function drawCapacity(state: MatchState): number {
  const total = LOOT_CAPACITY_ODDS.reduce((sum, { weight }) => sum + weight, 0);
  let rank = drawIndex(state.loots, total);
  for (const { capacity, weight } of LOOT_CAPACITY_ODDS) {
    if (rank < weight) return capacity;
    rank -= weight;
  }
  throw new RangeError("loot capacity odds must have whole weights");
}

/**
 * Met en main la carte d'un loot tiré, et rend son identifiant. Une carte
 * behavior y arrive en un exemplaire neuf, à la capacité que le sort lui donne.
 */
export function winLoot(
  state: MatchState,
  player: PlayerState,
  { cardId }: Loot,
): CardId {
  const card = matchContent(state).cards.getCard(cardId);
  if (card?.graft) {
    return dealCardCopy(state, player, card, drawCapacity(state));
  }
  addToHand(player, cardId);
  return cardId;
}

/**
 * Tire un loot de l'une de ces familles dans le LootPool du joueur, et l'en
 * retire. Une carte behavior arrive en main en un exemplaire neuf : ce que le
 * joueur tient déjà n'y change rien. Une autre carte n'y est jamais deux fois :
 * son loot attend un autre tirage. `null` si rien ne peut être tiré ; le pool
 * ne change alors pas.
 */
export function drawLoot(
  state: MatchState,
  playerId: PlayerId,
  familyIds: ReadonlyArray<EssenceFamilyId>,
): Loot | null {
  const { loots } = state;
  const player = state.players.get(playerId);
  if (!player) return null;
  const pool = lootPoolOf(loots, playerId);
  const drawable = pool.filter(
    (loot) =>
      (isBehaviorCard(state, loot) || !isInHand(player, loot.cardId)) &&
      lootFamiliesOf(state, loot).some((id) => familyIds.includes(id)),
  );
  if (drawable.length === 0) return null;
  const drawn = drawable[drawIndex(loots, drawable.length)]!;
  loots.pools.set(
    playerId,
    pool.filter((loot) => loot !== drawn),
  );
  return drawn;
}
