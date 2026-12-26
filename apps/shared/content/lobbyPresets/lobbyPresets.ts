import type { LobbyPreset } from "./LobbyPreset";
import { RACE_PRESET } from "./race.preset";

/**
 * Les presets qu'un lobby peut choisir, dans l'ordre où le formulaire les
 * propose. Un nouveau s'ajoute à la fin : le réglage `preset` d'un lobby
 * est un rang dans cette liste (voir `presetOf`).
 */
export const LOBBY_PRESETS: ReadonlyArray<LobbyPreset> = Object.freeze([
  RACE_PRESET,
]);
