import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
} from "../../Core/Contracts/Player.contract";
import type { World } from "../../Core/ECS/World";
import { message, type Message } from "../../Core/I18n/Message";
import { DeltaTimeResource } from "../../Core/Runtime/RuntimeResources";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import { CardFacts } from "../Resources/CardFacts.resource";
import { describeCardLabel } from "./presentCard";
import { describeCardSave } from "./presentCardSave";
import {
  describePlayRejection,
  PLAY_NOTICE_DURATION_MS,
} from "./presentPlayRejection";

/** Ce que le joueur lit du sort de sa dernière carte. */
export interface PlayNotice {
  readonly text: Message;
  /** Vrai : une bonne nouvelle (carte sauvegardée ou gagnée), pas un refus. */
  readonly success: boolean;
}

/** Le message affiché et le temps qu'il lui reste ; à garder par la vue. */
export interface PlayNoticeTimer {
  notice: PlayNotice | null;
  remainingMs: number;
}

export function createPlayNoticeTimer(): PlayNoticeTimer {
  return { notice: null, remainingMs: 0 };
}

/**
 * Avance le message d'une frame. Un refus adressé au joueur actif (pose,
 * création, retrait) et le sort d'une carte qu'il a demandé de sauvegarder
 * s'affichent quelques secondes, comme une carte gagnée sur la carte ; une pose réussie les efface. Le fait ne vit
 * qu'une frame : la minuterie garde le message.
 *
 * Rend vrai quand la vue doit redessiner le message : il vient d'arriver
 * (même identique au précédent) ou de s'effacer.
 */
export function advancePlayNotice(
  world: World,
  timer: PlayNoticeTimer,
): boolean {
  const facts = CardFacts.of(world);
  const { playerId } = world.requireComponent(
    world.resources.get(SelectedPlayerResource).entity,
    PlayerIdentityComponentType,
  );
  const isLocal = (fact: { playerId: string }) => fact.playerId === playerId;
  // La bibliothèque visée (ES2020) n'a pas `Array.at`.
  const refusals = [
    ...facts.read("card:play-rejected"),
    ...facts.read("card:create-rejected"),
    ...facts.read("card:discard-rejected"),
  ].filter(isLocal);
  const refusal = refusals[refusals.length - 1];
  if (refusal) {
    timer.remainingMs = PLAY_NOTICE_DURATION_MS;
    timer.notice = {
      text: describePlayRejection(refusal.reason),
      success: false,
    };
    return true;
  }
  const saves = facts.read("card:saved").filter(isLocal);
  const saved = saves[saves.length - 1];
  if (saved) {
    timer.remainingMs = PLAY_NOTICE_DURATION_MS;
    timer.notice = describeCardSave(saved.result);
    return true;
  }
  const loots = facts.read("card:looted").filter(isLocal);
  const looted = loots[loots.length - 1];
  if (looted) {
    const card = world.resources
      .get(CardCatalogResource)
      .getCard(looted.cardId);
    timer.remainingMs = PLAY_NOTICE_DURATION_MS;
    timer.notice = {
      text: message("cards:looted", {
        card: describeCardLabel(
          card?.modelId ?? looted.cardId,
          card?.label ?? looted.cardId,
        ),
      }),
      success: true,
    };
    return true;
  }
  if (timer.remainingMs <= 0) return false;
  timer.remainingMs = facts.read("card:played").some(isLocal)
    ? 0
    : timer.remainingMs - world.resources.get(DeltaTimeResource).milliseconds;
  if (timer.remainingMs > 0) return false;
  timer.remainingMs = 0;
  timer.notice = null;
  return true;
}
