import { describe, expect, it } from "vitest";
import type { ErrorCode } from "@/shared/contracts/errors";
import {
  BLUE_PLAYER,
  createTestEngine,
  RED_PLAYER,
  rejectionOf,
  stepWithoutCycle,
} from "../Testing/fixtures";
import type { Command } from "../types";

const BASE_CARD = "mushroom:cell";

const create = (cardId: string, playerId = BLUE_PLAYER): Command => ({
  type: "createCard",
  playerId,
  commandId: `create-${cardId}`,
  cardId,
  label: cardId,
  cells: [{ x: 0, y: 0, familyId: "flora" }],
});

const discard = (cardId: string, playerId = BLUE_PLAYER): Command => ({
  type: "discardCard",
  playerId,
  commandId: "d1",
  cardId,
});

describe("discardCard", () => {
  it("retire de la main une carte créée pendant la partie", () => {
    const engine = createTestEngine({ initialHand: [BASE_CARD] });
    stepWithoutCycle(engine, [create("card:a"), create("card:b")]);

    const result = stepWithoutCycle(engine, [discard("card:a")]);

    expect(result.rejections).toEqual([]);
    expect(result.events).toEqual([]);
    const player = engine.state.players.get(BLUE_PLAYER)!;
    expect(player.hand).toEqual([BASE_CARD, "card:b"]);
    expect(player.ownCards).toEqual(["card:b"]);
    // La partie connaît toujours la carte : ses cellules posées restent.
    expect(engine.state.cards.created.map(({ id }) => id)).toEqual([
      "card:a",
      "card:b",
    ]);
  });

  describe("refus, sans modifier l'état", () => {
    it.each<[ErrorCode, string, Command]>([
      ["PLAYER_NOT_FOUND", "joueur inconnu", discard("card:a", "ghost")],
      ["CARD_NOT_IN_HAND", "carte inconnue", discard("card:ghost")],
      [
        "CARD_NOT_IN_HAND",
        "carte créée par un autre joueur",
        discard("card:a", RED_PLAYER),
      ],
      [
        "CARD_LOCKED",
        "carte avec laquelle le joueur est entré",
        discard(BASE_CARD),
      ],
    ])("%s : %s", (code, _what, command) => {
      const engine = createTestEngine({ initialHand: [BASE_CARD] });
      stepWithoutCycle(engine, [create("card:a")]);

      expect(rejectionOf(engine, command)).toBe(code);
    });
  });
});
