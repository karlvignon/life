import { Application } from "pixi.js";
import { GameWorld } from "./Core/World/Game.world";
import type { DevOptions } from "./Core/Systems/DevUI.system";

const devOptions = {
  display: {
    devUi: true,
    displayChunkRender: false,
  },
} satisfies DevOptions;

(async () => {
  const app = new Application();

  await app.init({
    background: "#1099bb",
    resizeTo: window,
    resolution: window.devicePixelRatio,
    autoDensity: true,
  });

  document.getElementById("pixi-container")!.appendChild(app.canvas);

  new GameWorld(app, {
    gameOptions: {
      initialSpeed: 1,
      maxSpeed: 20,
      minSpeed: 0,
    },
    devOptions,
  });
})();
