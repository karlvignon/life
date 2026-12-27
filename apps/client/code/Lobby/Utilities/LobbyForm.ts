import {
  boundLobbyConfig,
  LOBBY_CONFIG_FIELDS,
  LOBBY_CONFIG_KEYS,
  resolveLobbyConfig,
  seatCount,
  type LobbyConfig,
  type LobbyConfigField,
  type LobbyConfigKey,
} from "@/shared/content/lobbyConfig";
import { LOBBY_PRESETS } from "@/shared/content/lobbyPresets/lobbyPresets";
import {
  contentMessage,
  literal,
  message,
  type Message,
} from "../../Core/I18n/Message";

/** Onglet du lobby sans preset : il se règle réglage par réglage. */
export const CUSTOM_LOBBY_LABEL: Message = message("lobby:form.custom");

/** Un réglage du formulaire, hors le choix du preset : c'est l'onglet. */
export type LobbySettingKey = Exclude<LobbyConfigKey, "preset">;

const SETTING_KEYS = LOBBY_CONFIG_KEYS.filter(
  (key): key is LobbySettingKey => key !== "preset",
);

/** Un onglet du formulaire : le lobby sur mesure, ou un preset. */
export interface LobbyFormTab {
  /** Valeur du réglage `preset` que cet onglet choisit. */
  readonly preset: number;
  readonly label: Message;
  readonly active: boolean;
}

/** Une ligne du formulaire de lobby : un réglage et ce qu'on peut en faire. */
export interface LobbyFormRow {
  readonly key: LobbySettingKey;
  readonly label: Message;
  readonly value: number;
  /** Ce que la ligne montre : le nombre, ou le nom du choix qu'il désigne. */
  readonly text: Message;
  readonly canDecrease: boolean;
  readonly canIncrease: boolean;
}

/**
 * Les onglets du formulaire : « Custom » d'abord, puis un par preset de
 * `LOBBY_PRESETS`. Un preset ajouté à la liste a son onglet sans rien écrire.
 */
export function lobbyFormTabs(config: LobbyConfig): LobbyFormTab[] {
  return [
    CUSTOM_LOBBY_LABEL,
    ...LOBBY_PRESETS.map(({ id, label }) =>
      contentMessage(`lobbyPresets.${id}.label`, label),
    ),
  ].map((label, preset) => ({
    preset,
    label,
    active: config.preset === preset,
  }));
}

/**
 * Les réglages de l'onglet « Custom », une ligne par réglage de
 * `LOBBY_CONFIG_FIELDS` : un réglage ajouté à la table apparaît ici sans rien
 * écrire. Aucune ligne sous un preset : il n'a rien à régler.
 */
export function lobbyFormRows(config: LobbyConfig): LobbyFormRow[] {
  if (config.preset !== 0) return [];
  return SETTING_KEYS.map((key) => {
    const field: LobbyConfigField = LOBBY_CONFIG_FIELDS[key];
    const { label, min, max } = field;
    const value = config[key];
    const choice = field.choices?.[value - min];
    return {
      key,
      label: contentMessage(`lobbyConfig.${key}.label`, label),
      value,
      text:
        choice === undefined
          ? literal(String(value))
          : contentMessage(`lobbyConfig.${key}.choices.${value - min}`, choice),
      canDecrease: value > min,
      canIncrease: value < max,
    };
  });
}

/**
 * Ce qu'un preset crée, en une ligne, à la place des réglages ; `null` pour
 * l'onglet « Custom ».
 */
export function lobbyPresetSummary(config: LobbyConfig): Message | null {
  if (config.preset === 0) return null;
  const lobby = resolveLobbyConfig(config);
  return message("lobby:form.presetSummary", {
    width: lobby.gridWidth,
    height: lobby.gridHeight,
    players: message("lobby:form.players", { count: seatCount(lobby) }),
    sacredTrees: message("lobby:form.sacredTrees", {
      count: lobby.sacredTreeCount,
    }),
  });
}

/**
 * Le formulaire passé sur cet onglet. Ses réglages « Custom » ne bougent
 * pas : ils se retrouvent en y revenant.
 */
export function selectLobbyPreset(
  config: LobbyConfig,
  preset: number,
): LobbyConfig {
  return boundLobbyConfig({ ...config, preset });
}

/** Le lobby avec ce réglage un cran plus haut ou plus bas, dans ses bornes. */
export function stepLobbyConfig(
  config: LobbyConfig,
  key: LobbySettingKey,
  direction: -1 | 1,
): LobbyConfig {
  const { step } = LOBBY_CONFIG_FIELDS[key];
  return boundLobbyConfig({
    ...config,
    [key]: config[key] + direction * step,
  });
}
