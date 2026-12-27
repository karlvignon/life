import type { ErrorCode } from "@/shared/contracts/errors";
import type { ServerEvents } from "@/shared/contracts/events";
import type { ClearMapDto } from "@/shared/contracts/messages/clearMap.message";
import type { CreateCardDto } from "@/shared/contracts/messages/createCard.message";
import type { DiscardCardDto } from "@/shared/contracts/messages/discardCard.message";
import type { PlayCardDto } from "@/shared/contracts/messages/playCard.message";
import type { GiveCardDto } from "@/shared/contracts/messages/giveCard.message";
import type { RemoveCardDto } from "@/shared/contracts/messages/removeCard.message";
import type { SetCardRulesDto } from "@/shared/contracts/messages/setCardRules.message";
import type { SetSpeedDto } from "@/shared/contracts/messages/setSpeed.message";
import type { SetWaypointDto } from "@/shared/contracts/messages/setWaypoint.message";
import type { SetWeatherOverrideDto } from "@/shared/contracts/messages/setWeatherOverride.message";
import type { CardId } from "@/shared/content/cards/Card.type";
import type { CellIndex } from "@/shared/content/map/grid";
import type { MatchLayout } from "@/shared/content/matchLayout";
import type { PlayerId } from "@/shared/content/players";
import type { AttributesState } from "./attributes/modifiers";
import type { BoardState } from "./board/board";
import type { CardsState } from "./cards/cards";
import type { ClockState } from "./clock/clock";
import type { LootsState } from "./loots/loots";
import type { ObjectivesState } from "./objectives/objectives";
import type { PlantsState } from "./plants/plants";
import type { PlayerState } from "./player/player";
import type { MatchRules } from "./rules";
import type { SeasonState } from "./season/season";
import type { WeatherState } from "./weather/weather";

/**
 * État d'une partie : la source de vérité. Donnée seule (objets, tableaux,
 * `Map`, `Set`), sans classe ni fonction : elle se recopie et se compare
 * telle quelle.
 */
export interface MatchState {
  readonly rules: MatchRules;
  /** Nombre de pas achevés. */
  tick: number;
  clock: ClockState;
  season: SeasonState;
  weather: WeatherState;
  /** Joueurs par identifiant, dans l'ordre de leur entrée. */
  players: Map<PlayerId, PlayerState>;
  cards: CardsState;
  board: BoardState;
  attributes: AttributesState;
  plants: PlantsState;
  objectives: ObjectivesState;
  loots: LootsState;
  /**
   * Disposition de départ, une fois ses fixtures et ses pickups posés (`placeFixtures`) ;
   * `null` pour une partie sans fixture. Vider la carte y ramène.
   */
  layout: MatchLayout | null;
}

/**
 * Intention d'un joueur, déjà validée en format par la room. `playerId` vient
 * de l'authentification, jamais du message.
 */
export type Command =
  | ({ type: "playCard"; playerId: PlayerId } & PlayCardDto)
  | ({
      type: "createCard";
      playerId: PlayerId;
      /** Identifiant de la nouvelle carte, fourni par la room (R8). */
      cardId: CardId;
      /** Nom de la nouvelle carte, fourni par la room. */
      label: string;
    } & CreateCardDto)
  | ({ type: "discardCard"; playerId: PlayerId } & DiscardCardDto)
  | ({ type: "setWaypoint"; playerId: PlayerId } & SetWaypointDto)
  | ({ type: "clearMap"; playerId: PlayerId } & ClearMapDto)
  | ({ type: "setSpeed"; playerId: PlayerId } & SetSpeedDto)
  | ({ type: "setCardRules"; playerId: PlayerId } & SetCardRulesDto)
  | ({ type: "giveCard"; playerId: PlayerId } & GiveCardDto)
  | ({ type: "removeCard"; playerId: PlayerId } & RemoveCardDto)
  | ({
      type: "setWeatherOverride";
      playerId: PlayerId;
    } & SetWeatherOverrideDto);

export type CommandType = Command["type"];

/** Fait ponctuel décidé par le moteur, que la room envoie tel quel. */
export type EngineEvent = {
  [TName in keyof ServerEvents]: {
    /** Destinataire ; `null` pour tous les joueurs. */
    readonly playerId: PlayerId | null;
    readonly type: TName;
    readonly payload: ServerEvents[TName];
  };
}[keyof ServerEvents];

export type CommandResult =
  | { ok: true; events?: ReadonlyArray<EngineEvent> }
  | { ok: false; code: ErrorCode };

export interface Rejection {
  playerId: PlayerId;
  commandId: string;
  code: ErrorCode;
}

/** Ce qu'un pas a décidé et changé, pour la room et sa projection. */
export interface StepResult {
  readonly rejections: ReadonlyArray<Rejection>;
  readonly events: ReadonlyArray<EngineEvent>;
  /** Cases dont la cellule a changé, est née ou a disparu. */
  readonly touchedCells: ReadonlySet<CellIndex>;
  /** Rangs des modificateurs posés ou retirés. */
  readonly touchedModifiers: ReadonlySet<number>;
  /** Cases dont le spore est apparu, a changé d'équipe ou a disparu. */
  readonly touchedSpores: ReadonlySet<CellIndex>;
  /** Cases dont le pickup est apparu ou a disparu. */
  readonly touchedPickups: ReadonlySet<CellIndex>;
}
