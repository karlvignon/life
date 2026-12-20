import type { PlayerId } from "@/shared/contracts/Player";
import type { TeamId } from "@/shared/contracts/Team";
import type { EventEmitter } from "../../Core/Events/FrameEventQueue";

export interface PlayerConfig {
  id?: PlayerId;
  label?: string;
  maximumStamina?: number;
  initialStamina?: number;
}

export interface LocalPlayerConfig extends PlayerConfig {
  readonly id: PlayerId;
  readonly teamId: TeamId;
}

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

export interface ParentLayoutBounds {
  readonly width: number;
  readonly height: number;
}

export const DEFAULT_MAXIMUM_STAMINA = 100;
export const DEFAULT_PLAYER_ID: PlayerId = "local-player";
export const SECOND_LOCAL_PLAYER_ID: PlayerId = "local-player-2";
export const THIRD_LOCAL_PLAYER_ID: PlayerId = "local-player-3";
export const FOURTH_LOCAL_PLAYER_ID: PlayerId = "local-player-4";
