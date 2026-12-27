import { describe, expect, it } from "vitest";
import {
  PlayerIdentityComponentType,
  SelectedPlayerResource,
} from "../../Core/Contracts/Player.contract";
import { cardCopyId } from "@/shared/content/cards/CardCopy";
import { LOOT_CARDS } from "@/shared/content/cards/Loot/loot.cards";
import { createMatchContent } from "@/shared/content/matchContent";
import { World } from "../../Core/ECS/World";
import { message } from "../../Core/I18n/Message";
import { DeltaTimeResource } from "../../Core/Runtime/RuntimeResources";
import { CardCatalogResource } from "../Resources/CardCatalog.resource";
import { CardFacts } from "../Resources/CardFacts.resource";
import { describeCardLabel } from "./presentCard";
import { describeCardSave } from "./presentCardSave";
import {
  describePlayRejection,
  PLAY_NOTICE_DURATION_MS,
} from "./presentPlayRejection";
import { advancePlayNotice, createPlayNoticeTimer } from "./PlayNotice";

const LOCAL = "player-local";
const OTHER = "player-other";
const CARD = "flora:flora-birth";

/** Un monde réduit au joueur actif, aux faits de cartes et au temps. */
function setup(frameMs = 16) {
  const world = new World();
  const entity = world.createEntity();
  world.addComponent(entity, PlayerIdentityComponentType, {
    playerId: LOCAL,
    label: "Local",
  });
  world.resources.add(SelectedPlayerResource, { entity });
  world.resources.add(DeltaTimeResource, { milliseconds: frameMs });
  const facts = CardFacts.install(world);
  const timer = createPlayNoticeTimer();
  /** Une frame : le message avance, puis les faits de la frame s'effacent. */
  const frame = () => {
    const changed = advancePlayNotice(world, timer);
    facts.clear();
    return changed;
  };
  return { world, facts, timer, frame };
}

describe("advancePlayNotice", () => {
  it("shows nothing while nothing happened to the player's cards", () => {
    const { timer, frame } = setup();

    expect(frame()).toBe(false);
    expect(timer.notice).toBeNull();
  });

  it("shows why the local player's card was refused", () => {
    const { facts, timer, frame } = setup();
    facts.emit("card:play-rejected", {
      playerId: LOCAL,
      cardId: CARD,
      reason: "NOT_ENOUGH_STAMINA",
    });

    expect(frame()).toBe(true);
    expect(timer.notice).toEqual({
      text: describePlayRejection("NOT_ENOUGH_STAMINA"),
      success: false,
    });
  });

  it("ignores what happens to another player's cards", () => {
    const { facts, timer, frame } = setup();
    facts.emit("card:play-rejected", {
      playerId: OTHER,
      cardId: CARD,
      reason: "NOT_ENOUGH_STAMINA",
    });
    facts.emit("card:saved", {
      playerId: OTHER,
      cardId: CARD,
      result: "saved",
    });

    expect(frame()).toBe(false);
    expect(timer.notice).toBeNull();
  });

  it.each(["card:create-rejected", "card:discard-rejected"] as const)(
    "shows a refused %s like a refused play",
    (fact) => {
      const { facts, timer, frame } = setup();
      facts.emit(fact, {
        playerId: LOCAL,
        cardId: CARD,
        reason: "CARD_LOCKED",
      });

      expect(frame()).toBe(true);
      expect(timer.notice?.text).toEqual(describePlayRejection("CARD_LOCKED"));
    },
  );

  it("tells the player whether the card was saved", () => {
    const { facts, timer, frame } = setup();
    facts.emit("card:saved", {
      playerId: LOCAL,
      cardId: CARD,
      result: "saved",
    });

    expect(frame()).toBe(true);
    expect(timer.notice).toEqual(describeCardSave("saved"));
    expect(timer.notice?.success).toBe(true);
  });

  it("tells the player which card they found on the map", () => {
    const { world, facts, timer, frame } = setup();
    const [loot] = LOOT_CARDS;
    const catalog = createMatchContent().cards;
    world.resources.add(CardCatalogResource, catalog);
    facts.emit("card:looted", { playerId: OTHER, cardId: loot!.id });
    expect(frame()).toBe(false);

    // Gagnée en un exemplaire : elle se nomme comme la carte du jeu.
    facts.emit("card:looted", {
      playerId: LOCAL,
      cardId: cardCopyId({ modelId: loot!.id, capacity: 2, number: 4 }),
    });

    expect(frame()).toBe(true);
    expect(timer.notice).toEqual({
      text: message("cards:looted", {
        card: describeCardLabel(loot!.id, loot!.label),
      }),
      success: true,
    });
  });

  it("keeps the message on screen for its duration, then clears it", () => {
    const frameMs = PLAY_NOTICE_DURATION_MS / 4;
    const { facts, timer, frame } = setup(frameMs);
    facts.emit("card:play-rejected", {
      playerId: LOCAL,
      cardId: CARD,
      reason: "CELL_OCCUPIED",
    });
    frame();

    // Trois frames n'épuisent pas la durée : rien ne change à l'écran.
    expect([frame(), frame(), frame()]).toEqual([false, false, false]);
    expect(timer.notice).not.toBeNull();

    expect(frame()).toBe(true);
    expect(timer.notice).toBeNull();
    // Une fois effacé, il ne redemande plus rien à la vue.
    expect(frame()).toBe(false);
  });

  it("asks for a redraw when the same refusal comes again", () => {
    const { facts, frame } = setup();
    const refuse = () =>
      facts.emit("card:play-rejected", {
        playerId: LOCAL,
        cardId: CARD,
        reason: "CELL_OCCUPIED",
      });
    refuse();
    frame();
    refuse();

    expect(frame()).toBe(true);
  });

  it("clears the message as soon as the player plays a card", () => {
    const { facts, timer, frame } = setup();
    facts.emit("card:play-rejected", {
      playerId: LOCAL,
      cardId: CARD,
      reason: "CELL_OCCUPIED",
    });
    frame();
    facts.emit("card:played", { playerId: LOCAL, cardId: CARD });

    expect(frame()).toBe(true);
    expect(timer.notice).toBeNull();
  });

  it("keeps the message when another player plays a card", () => {
    const { facts, timer, frame } = setup();
    facts.emit("card:play-rejected", {
      playerId: LOCAL,
      cardId: CARD,
      reason: "CELL_OCCUPIED",
    });
    frame();
    facts.emit("card:played", { playerId: OTHER, cardId: CARD });

    expect(frame()).toBe(false);
    expect(timer.notice).not.toBeNull();
  });
});
