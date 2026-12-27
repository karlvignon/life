import "./styles/globals.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { I18nextProvider } from "react-i18next";
import { AppFlow, type AppScreen } from "@/client/code/App/AppFlow";
import type { GameConfig } from "@/client/code/App/GameConfig";
import { i18n } from "@/client/code/Core/I18n/translate";
import type { DevOptions } from "@/client/code/DevTools/main";
import {
  connectColyseus,
  tabReconnectionStore,
} from "@/client/code/Lobby/main";
import { App } from "./App/components/app";
import { AppErrorBoundary } from "./App/components/app-error-boundary";
import { AppErrorScreen } from "./App/components/app-error-screen";
import { Game, type GameUi } from "./App/Game";
import { ViewStore } from "./Core/Utilities/ViewStore";
import { loadLobbyConfig, saveLobbyConfig } from "./Lobby/view";
import { BEHAVIOR_ICON_PIXELS } from "./Map/view";
import { renderBehaviorIconMarkup } from "./Plants/view";

const devOptions = {
  display: {
    devUi: true,
    displayChunkRender: false,
  },
} satisfies DevOptions;

/** Port du serveur de jeu (voir `apps/server/src/ServerEnv.ts`). */
const SERVER_PORT = 2567;
/**
 * Adresse du serveur de jeu. Par défaut, la machine qui sert cette page :
 * en dev c'est la boucle locale, comme le serveur. `VITE_SERVER_URL` la
 * remplace.
 */
const SERVER_URL: string =
  import.meta.env.VITE_SERVER_URL ??
  `${window.location.protocol}//${window.location.hostname}:${SERVER_PORT}`;

/** Un stockage du navigateur, ou rien s'il le refuse. */
function storage(pick: () => Storage): Storage | undefined {
  try {
    return pick();
  } catch {
    return undefined;
  }
}

// Les règles de la partie viennent du serveur : il ne reste ici que ce qui
// regarde ce client.
const config: GameConfig = {
  devOptions,
  // La carte est en volume : une case mesure 1 dans la scène, et le joueur
  // la regarde depuis une caméra en orbite.
  map: { cellSize: 1, camera: "orbit" },
};
// Les mêmes icônes que l'interface, remises en texte à la scène.
const behaviorIcons = renderBehaviorIconMarkup(BEHAVIOR_ICON_PIXELS);
const localStorage = storage(() => window.localStorage);
const scene = document.getElementById("scene")!;
const screen = new ViewStore<AppScreen | null>(null);
/** L'interface de la partie en cours : elle naît et meurt avec elle. */
const gameUi = new ViewStore<GameUi | null>(null);

// Pas de partie sans serveur ni sans compte : le joueur se connecte, compose
// son deck s'il le veut, choisit un lobby et sa place, y attend les autres,
// et le jeu ne se monte qu'au démarrage.
const flow = new AppFlow({
  ...connectColyseus(
    SERVER_URL,
    tabReconnectionStore(storage(() => window.sessionStorage)),
  ),
  show: (state) => screen.set(state),
  startGame: (session) => {
    const game = new Game(scene, config, session, {
      onLeave: () => void flow.leave(),
      onCrash: (error) => {
        console.error("The game stopped on an error", error);
        void flow.gameFailed();
      },
      behaviorIcons,
    });
    gameUi.set(game.ui);
    return {
      destroy: () => {
        gameUi.set(null);
        game.destroy();
      },
    };
  },
});

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <AppErrorBoundary fallback={<AppErrorScreen />}>
        <App
          screen={screen}
          game={gameUi}
          flow={flow}
          initialLobbyConfig={loadLobbyConfig(localStorage)}
          canCreateLobby={devOptions.display.devUi}
          onRememberLobby={(lobby) => saveLobbyConfig(localStorage, lobby)}
        />
      </AppErrorBoundary>
    </I18nextProvider>
  </StrictMode>,
);
void flow.start();
