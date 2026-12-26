import { expect, it, vi } from "vitest";
import { GameClient } from "@/game/code/App/GameClient";
import { FakePlatform } from "@/game/code/Core/Runtime/FakePlatform";
import { appliedTick } from "@/game/code/Net/main";
import { LocalSession } from "../LocalSession";

// Charger PixiJS depuis le client sans écran, même par un import indirect,
// échoue : c'est la garantie que les tests de boucle complète tournent sans
// renderer.
vi.mock("pixi.js", () => {
  throw new Error("the headless client must not load pixi.js");
});

it("runs a whole game on the client without loading pixi.js", () => {
  const session = new LocalSession();
  const client = new GameClient(new FakePlatform(320, 240), {}, session);

  for (let frame = 0; frame < 8; frame += 1) client.frame(session.tickMs);

  expect(appliedTick(client.runtime.world)).toBe(8);
});
