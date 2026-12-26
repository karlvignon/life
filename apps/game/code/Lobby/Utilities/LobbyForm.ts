import {
  LOBBY_CONFIG_FIELDS,
  LOBBY_CONFIG_KEYS,
  resolveLobbyConfig,
  type LobbyConfig,
  type LobbyConfigKey,
} from "@/server/src/content/lobbyConfig";

/** Une ligne du formulaire de lobby : un réglage et ce qu'on peut en faire. */
export interface LobbyFormRow {
  readonly key: LobbyConfigKey;
  readonly label: string;
  readonly value: number;
  readonly canDecrease: boolean;
  readonly canIncrease: boolean;
}

/**
 * Le formulaire d'un lobby, une ligne par réglage de `LOBBY_CONFIG_FIELDS` :
 * un réglage ajouté à la table apparaît ici sans rien écrire.
 */
export function lobbyFormRows(config: LobbyConfig): LobbyFormRow[] {
  return LOBBY_CONFIG_KEYS.map((key) => {
    const { label, min, max } = LOBBY_CONFIG_FIELDS[key];
    const value = config[key];
    return {
      key,
      label,
      value,
      canDecrease: value > min,
      canIncrease: value < max,
    };
  });
}

/** Le lobby avec ce réglage un cran plus haut ou plus bas, dans ses bornes. */
export function stepLobbyConfig(
  config: LobbyConfig,
  key: LobbyConfigKey,
  direction: -1 | 1,
): LobbyConfig {
  const { step } = LOBBY_CONFIG_FIELDS[key];
  return resolveLobbyConfig({
    ...config,
    [key]: config[key] + direction * step,
  });
}
