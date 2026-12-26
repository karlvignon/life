import {
  boundLobbyConfig,
  type LobbyConfig,
} from "@/server/src/content/lobbyConfig";

const STORAGE_KEY = "life.lobby-config";

/**
 * Le dernier lobby demandé depuis ce navigateur, pour le relancer sans
 * ressaisir ses réglages : l'onglet choisi, et les réglages « Custom » même
 * sous un preset. Ce qui en revient est relu comme une donnée non fiable ;
 * un stockage absent ou refusé donne le lobby par défaut.
 */
export function loadLobbyConfig(storage: Storage | undefined): LobbyConfig {
  try {
    return boundLobbyConfig(
      JSON.parse(storage?.getItem(STORAGE_KEY) ?? "null"),
    );
  } catch {
    return boundLobbyConfig(null);
  }
}

export function saveLobbyConfig(
  storage: Storage | undefined,
  config: LobbyConfig,
): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Sans stockage, le formulaire repart du lobby par défaut.
  }
}
