import { expect, it, vi } from "vitest";
import { GameClient } from "@/client/code/App/GameClient";
import { FakePlatform } from "@/client/code/Core/Runtime/FakePlatform";
import { appliedTick } from "@/client/code/Net/main";
import { LocalSession } from "../LocalSession";

// Charger PixiJS depuis le client sans écran, même par un import indirect,
// échoue : c'est la garantie que les tests de boucle complète tournent sans
// renderer.
vi.mock("pixi.js", () => {
  throw new Error("the headless client must not load pixi.js");
});
// De même pour l'affichage de `apps/game-v2` : ni Three.js, ni React.
vi.mock("three", () => {
  throw new Error("the headless client must not load three");
});
vi.mock("react", () => {
  throw new Error("the headless client must not load react");
});

it("runs a whole game on the client without loading a renderer", () => {
  const session = new LocalSession();
  const client = new GameClient(new FakePlatform(320, 240), {}, session);

  for (let frame = 0; frame < 8; frame += 1) client.frame(session.tickMs);

  expect(appliedTick(client.runtime.world)).toBe(8);
});
