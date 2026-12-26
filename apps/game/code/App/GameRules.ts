import type { CardId } from "@/server/src/content/cards/Card.type";
import type { CustomCardDraft } from "@/server/src/content/cards/CustomCard";
import type { CardRules } from "../Cards/main";
import type { SimulationSpeedConfig } from "@/server/src/content/simulationSpeed";
import type { MapGridConfig } from "../Map/main";
import type { VictoryConfig } from "../Objectives/main";
import type { PlantsBalanceConfig } from "../Plants/main";
import type { RosterPlayerConfig } from "@/server/src/content/roster";
import type {
  PlayerBalanceConfig,
  PlayerConfig,
  RosterShape,
} from "../Player/main";
import type { SeasonConfig } from "../Season/main";

/**
 * Données d'équilibrage de la partie. Chaque valeur appartient à une feature :
 * la racine de composition lui remet sa part.
 */
export type GameDataConfig = PlayerBalanceConfig & PlantsBalanceConfig;

/**
 * Règles de la partie : tout ce que l'autorité et ses répliques doivent avoir
 * en commun pour monter le même monde (grille, effectif, catalogue, bornes de
 * vitesse). Donnée sérialisable : l'autorité l'envoie à chaque client qui
 * arrive, et elle seule en décide.
 */
export interface GameRulesConfig {
  readonly simulation?: SimulationSpeedConfig;
  gameData?: GameDataConfig;
  /** Dimensions de la carte, en cases. */
  map?: MapGridConfig;
  season?: SeasonConfig;
  /** Nombre d'équipes et de joueurs par équipe ; deux de deux par défaut. */
  roster?: RosterShape;
  /** Surcharge du premier joueur de l'effectif. */
  player?: PlayerConfig;
  /**
   * Joueurs de la partie, donnés tels quels : en ligne ce sont les comptes
   * assis, dans l'ordre des places. Absent : ceux que l'effectif produit.
   */
  players?: ReadonlyArray<RosterPlayerConfig>;
  /** Cartes créées par les joueurs, ajoutées au catalogue au lancement. */
  customCards?: ReadonlyArray<CustomCardDraft>;
  /**
   * Cartes en main de chaque joueur au lancement ; par défaut, celles que
   * leur définition marque `inStartingHand` (Birth pattern, ToxicBloom). Le
   * spawn n'en est pas : il est déjà posé quand la partie se lance.
   */
  initialHand?: ReadonlyArray<CardId>;
  /** Règles de partie des cartes au lancement ; coûts normaux par défaut. */
  cardRules?: Partial<CardRules>;
  /**
   * Objectif de la partie : le nombre de sacred-trees qu'une équipe doit
   * tenir pour gagner. Absent : la partie n'a pas de fin.
   */
  victory?: VictoryConfig;
}
