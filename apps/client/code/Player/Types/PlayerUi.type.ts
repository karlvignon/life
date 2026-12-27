import type { PlayerId } from "@/shared/content/players";
import type { TeamId } from "@/shared/content/teams";
import type { EventEmitter } from "../../Core/Events/FrameEventQueue";
import type { Message } from "../../Core/I18n/Message";

export type { PlayerConfig, RosterPlayerConfig } from "@/shared/content/roster";

export interface PlayerSelectionOption {
  readonly id: PlayerId;
  /** Pseudo du joueur : il ne se traduit pas. */
  readonly label: Message;
  readonly teamId: TeamId;
  readonly teamLabel: Message;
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
