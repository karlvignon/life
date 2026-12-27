import { Application } from "pixi.js";
import { AppFlow } from "@/client/code/App/AppFlow";
import { Game } from "./App/Game";
import type { GameConfig } from "@/client/code/App/GameConfig";
import type { DevOptions } from "@/client/code/DevTools/main";
import { AccountScreen } from "./Account/view";
import { DeckScreen } from "./Deck/view";
import {
  connectColyseus,
  tabReconnectionStore,
} from "@/client/code/Lobby/main";
import { loadLobbyConfig, LobbyScreen, saveLobbyConfig } from "./Lobby/view";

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

(async () => {
  const app = new Application();

  await app.init({
    background: "#1099bb",
    resizeTo: window,
    resolution: window.devicePixelRatio,
    autoDensity: true,
  });

  document.getElementById("pixi-container")!.appendChild(app.canvas);

  // Les règles de la partie viennent du serveur : il ne reste ici que ce
  // qui regarde ce client.
  const config: GameConfig = { devOptions };
  const localStorage = storage(() => window.localStorage);

  const screen = new LobbyScreen({
    devPanel: devOptions.display.devUi,
    initialConfig: loadLobbyConfig(localStorage),
    onJoin: (roomId, seat) => void flow.joinLobby(roomId, seat),
    onTakeSeat: (seat) => flow.takeSeat(seat),
    onLaunch: () => flow.launchGame(),
    onLeave: () => void flow.leave(),
    onSignOut: () => void flow.signOut(),
    onOpenDeck: () => void flow.openDeck(),
    onCreateLobby: (lobby) => {
      saveLobbyConfig(localStorage, lobby);
      void flow.createLobby(lobby);
    },
  });
  const deckScreen = new DeckScreen({
    onToggleCard: (cardId) => flow.toggleDeckCard(cardId),
    onRemoveCard: (cardId) => void flow.removeCard(cardId),
    onSave: () => void flow.saveDeck(),
    onBack: () => flow.closeDeck(),
  });
  app.stage.addChild(screen, deckScreen);
  const layout = () => {
    screen.layout(app.screen.width, app.screen.height);
    deckScreen.layout(app.screen.width, app.screen.height);
  };
  app.renderer.on("resize", layout);
  layout();

  const accountScreen = new AccountScreen({
    parent: document.body,
    onSignIn: (email, password) => void flow.signIn(email, password),
    onRegister: (signUp) => void flow.register(signUp),
  });

  // Pas de partie sans serveur ni sans compte : le joueur se connecte,
  // compose son deck s'il le veut, choisit un lobby et sa place, y attend
  // les autres, et le jeu ne se monte qu'au démarrage.
  const flow = new AppFlow({
    ...connectColyseus(
      SERVER_URL,
      tabReconnectionStore(storage(() => window.sessionStorage)),
    ),
    show: (state) => {
      if (state.kind === "signedOut") {
        screen.hide();
        deckScreen.hide();
        accountScreen.show(state);
        return;
      }
      accountScreen.hide();
      if (state.kind === "deck") {
        screen.hide();
        deckScreen.show(state);
        return;
      }
      deckScreen.hide();
      if (state.kind === "playing") screen.hide();
      else screen.show(state);
    },
    startGame: (session) =>
      new Game(app, config, session, {
        onLeave: () => void flow.leave(),
        onCrash: (error) => {
          console.error("The game stopped on an error", error);
          void flow.gameFailed();
        },
      }),
  });
  void flow.start();
})();
