import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import type { PlayerId } from "@/shared/content/players";
import type { GameRulesConfig } from "../../App/main";
import type { WeatherOverride } from "@/shared/content/weather";
import type { ModifierChanges } from "../../Attributes/main";
import type { CardCommand, CardFactMap, CardsReplica } from "../../Cards/main";
import type { CellChanges } from "../../Core/Contracts/Cell.contract";
import type { SimulationClockState } from "../../Core/main";
import type { CellOffset } from "@/shared/content/map/grid";
import type { PickupChanges } from "../../Loots/main";
import type { SporeChanges, WaypointReplica } from "../../Map/main";
import type { ObjectivesReplica } from "../../Objectives/main";
import type { PlayerReplica } from "../../Player/main";
import type { WeatherReplica } from "../../Weather/main";

/**
 * Protocole entre l'autorité et ses répliques. Tout ce qui est ici est une
 * donnée sérialisable : ni classe, ni fonction, ni identifiant local à un
 * monde ECS.
 */

/**
 * Demande d'un client à l'autorité. Une commande ne dit que ce que le joueur
 * veut : l'autorité relit dans son propre état ce qu'elle a le droit de faire
 * et ce que ça coûte.
 */
export type GameCommand =
  | CardCommand
  | { readonly kind: "clear-map" }
  | {
      readonly kind: "set-waypoint";
      readonly playerId: PlayerId;
      /** `null` retire le waypoint. */
      readonly position: Readonly<CellOffset> | null;
    }
  | { readonly kind: "set-speed"; readonly stepsPerSecond: number }
  | {
      readonly kind: "weather-override";
      /** `null` retire l'override. */
      readonly override: Readonly<WeatherOverride> | null;
    };

/** Fait publié par l'autorité pendant un pas, relayé tel quel aux répliques. */
export type GameFact =
  | {
      [TType in keyof CardFactMap]: {
        readonly type: TType;
        readonly payload: CardFactMap[TType];
      };
    }[keyof CardFactMap]
  | { readonly type: "map:cleared" };

/**
 * Petit état de la partie, envoyé en entier : horloge, joueurs, mains,
 * règles, météo, objectifs, waypoints. Sur le réseau, c'est lui que porte le Schema
 * Colyseus.
 */
export interface SessionState {
  readonly clock: SimulationClockState;
  readonly players: ReadonlyArray<PlayerReplica>;
  /** Points des joueurs, et l'équipe gagnante une fois la partie finie. */
  readonly objectives: ObjectivesReplica;
  readonly cards: CardsReplica;
  readonly weather: WeatherReplica;
  /** Waypoints que ce client a le droit de connaître : celui de son joueur. */
  readonly waypoints: ReadonlyArray<WaypointReplica>;
}

/**
 * Gros état de la partie : cellules, spores, pickups, modificateurs, cartes
 * créées.
 * Envoyé en différences d'un pas à l'autre, ou en entier (`full`) à une
 * réplique qui arrive.
 */
export interface WorldDelta {
  /** Vrai : la réplique remplace son état au lieu de le modifier. */
  readonly full: boolean;
  readonly cells: CellChanges;
  readonly spores: SporeChanges;
  readonly pickups: PickupChanges;
  readonly modifiers: ModifierChanges;
  /** Cartes créées depuis la trame précédente ; toutes si `full`. */
  readonly createdCards: ReadonlyArray<CustomCardDraft>;
}

/** Ce que l'autorité envoie à la fin d'un pas. */
export interface ReplicationFrame {
  /** Numéro du pas de l'autorité qui a produit la trame. */
  readonly tick: number;
  readonly state: SessionState;
  /** Absent si rien n'a changé sur la carte pendant ce pas. */
  readonly world?: WorldDelta;
  /** Absent si rien n'a été décidé pendant ce pas. */
  readonly facts?: ReadonlyArray<GameFact>;
}

/** Ce que l'autorité dit à un client qui arrive, avant toute trame. */
export interface SessionWelcome {
  /** Règles de la partie : le client monte son monde avec celles-ci. */
  readonly rules: GameRulesConfig;
  /** Joueurs que ce client peut incarner. */
  readonly controlledPlayers: ReadonlyArray<PlayerId>;
  /** Durée d'un pas de l'autorité, en millisecondes. */
  readonly tickMs: number;
}
