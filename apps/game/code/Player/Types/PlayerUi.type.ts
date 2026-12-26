import type { PlayerId } from "@/server/src/content/players";
import type { TeamId } from "@/server/src/content/teams";
import type { EventEmitter } from "../../Core/Events/FrameEventQueue";

export type {
  PlayerConfig,
  RosterPlayerConfig,
} from "@/server/src/content/roster";

export interface PlayerSelectionOption {
  readonly id: PlayerId;
  readonly label: string;
  readonly teamId: TeamId;
  readonly teamLabel: string;
  readonly teamColor: number;
}

export type PlayerEventMap = {
  "player:select": { playerId: PlayerId };
};

export type PlayerEvents = EventEmitter<PlayerEventMap>;

export interface StaminaSnapshot {
  readonly current: number;
  readonly maximum: number;
}

/** Première et troisième places de l'effectif par défaut : une par équipe. */
export const DEFAULT_PLAYER_ID: PlayerId = "player-1";
export const THIRD_LOCAL_PLAYER_ID: PlayerId = "player-3";
