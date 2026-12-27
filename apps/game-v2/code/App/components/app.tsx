import type { LobbyConfig } from "@/shared/content/lobbyConfig";
import type { AppFlow, AppScreen } from "@/client/code/App/AppFlow";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import type { ViewStore } from "@/game-v2/code/Core/Utilities/ViewStore";
import { AccountScreen } from "../../Account/view";
import { DeckScreen } from "../../Deck/view";
import { LobbyBrowserScreen, LobbyRoomScreen } from "../../Lobby/view";
import type { GameUi } from "../Types/GameUi.type";
import { GameScreen } from "./game-screen";

interface AppProps {
  /** L'écran que `AppFlow` demande ; `null` avant sa première demande. */
  readonly screen: ViewStore<AppScreen | null>;
  /** L'interface de la partie en cours ; `null` hors partie. */
  readonly game: ViewStore<GameUi | null>;
  readonly flow: AppFlow;
  readonly initialLobbyConfig: LobbyConfig;
  readonly canCreateLobby: boolean;
  /** Le lobby qu'on crée est gardé, pour le relancer sans le ressaisir. */
  readonly onRememberLobby: (config: LobbyConfig) => void;
}

/**
 * L'interface : elle dessine l'écran que `AppFlow` décide, et lui rend ce
 * que le joueur demande. Aucun routeur : l'écran dépend de la
 * session (compte, lobby, partie), pas d'une adresse.
 */
export function App({
  screen,
  game,
  flow,
  initialLobbyConfig,
  canCreateLobby,
  onRememberLobby,
}: AppProps) {
  const state = useViewStore(screen);
  const gameUi = useViewStore(game);
  if (state === null) return null;

  switch (state.kind) {
    case "signedOut":
      return (
        <AccountScreen
          state={state}
          onSignIn={(email, password) => void flow.signIn(email, password)}
          onRegister={(signUp) => void flow.register(signUp)}
        />
      );
    case "browsing":
      return (
        <LobbyBrowserScreen
          state={state}
          initialConfig={initialLobbyConfig}
          canCreateLobby={canCreateLobby}
          onJoin={(roomId, seat) => void flow.joinLobby(roomId, seat)}
          onCreateLobby={(config) => {
            onRememberLobby(config);
            void flow.createLobby(config);
          }}
          onOpenDeck={() => void flow.openDeck()}
          onSignOut={() => void flow.signOut()}
        />
      );
    case "connecting":
    case "waiting":
      return (
        <LobbyRoomScreen
          state={state}
          onTakeSeat={(seat) => flow.takeSeat(seat)}
          onLaunch={() => flow.launchGame()}
          onLeave={() => void flow.leave()}
        />
      );
    case "deck":
      return (
        <DeckScreen
          state={state}
          onToggleCard={(cardId) => flow.toggleDeckCard(cardId)}
          onRemoveCard={(cardId) => void flow.removeCard(cardId)}
          onSave={() => void flow.saveDeck()}
          onBack={() => flow.closeDeck()}
        />
      );
    case "playing":
      // La scène 3D occupe l'écran ; l'interface se pose dessus.
      return gameUi && <GameScreen ui={gameUi} />;
  }
}
