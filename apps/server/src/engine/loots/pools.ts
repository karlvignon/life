import type { CardId, EssenceFamilyId } from "@/shared/content/cards/Card.type";
import type { Loot } from "@/shared/content/loots";
import type { PlayerId } from "@/shared/content/players";
import { matchContent } from "../content";
import { isInHand } from "../player/hand";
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

/**
 * Tire un loot de l'une de ces familles dans le LootPool du joueur, et l'en
 * retire. Une main n'a pas deux fois la même carte : un loot dont la carte y
 * est déjà attend un autre tirage. `null` si rien ne peut être tiré ; le pool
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
      !isInHand(player, loot.cardId) &&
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
