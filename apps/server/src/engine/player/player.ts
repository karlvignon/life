import type { CardId } from "@/shared/content/cards/Card.type";
import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import { DEFAULT_MAXIMUM_STAMINA } from "@/shared/content/playerBalance";
import type { PlayerId } from "@/shared/content/players";
import type { TeamId } from "@/shared/content/teams";

/** Participant d'une partie : sa place dans une équipe, sa stamina, sa main. */
export interface PlayerState {
  /** Égal à l'identifiant du compte. */
  readonly id: PlayerId;
  readonly label: string;
  readonly teamId: TeamId;
  stamina: number;
  readonly maximumStamina: number;
  /** Cartes en main, sans doublon, dans l'ordre où elles y sont entrées. */
  hand: CardId[];
  /**
   * Celles de sa main qu'il a créées pendant cette partie : il peut les
   * remplacer et les retirer. Les autres, avec lesquelles il est entré, sont
   * verrouillées.
   */
  ownCards: CardId[];
}

/** Ce que la room sait d'un joueur qui entre dans la partie. */
export interface PlayerSeed {
  readonly teamId: TeamId;
  /** Nom affiché ; l'identifiant du joueur par défaut. */
  readonly label?: string;
  /** Main de départ ; celle de la partie par défaut. */
  readonly hand?: ReadonlyArray<CardId>;
  /**
   * Cartes qu'il a créées avant cette partie et que sa main cite : elles
   * entrent au catalogue de la partie avec lui.
   */
  readonly cards?: ReadonlyArray<CustomCardDraft>;
  /**
   * Cartes à usage unique de son LootPool ; toutes les cartes de loot du jeu
   * par défaut.
   */
  readonly loots?: ReadonlyArray<CardId>;
  readonly maximumStamina?: number;
  readonly initialStamina?: number;
}

/** Valide les données du joueur et produit son état initial. */
export function createPlayer(
  id: PlayerId,
  seed: PlayerSeed,
  hand: ReadonlyArray<CardId>,
): PlayerState {
  const label = seed.label ?? id;
  if (!id.trim()) throw new RangeError("player id must not be empty");
  if (!label.trim()) throw new RangeError("player label must not be empty");

  const maximumStamina = seed.maximumStamina ?? DEFAULT_MAXIMUM_STAMINA;
  if (!Number.isFinite(maximumStamina) || maximumStamina <= 0) {
    throw new RangeError("maximumStamina must be a finite positive number");
  }
  const initialStamina = seed.initialStamina ?? maximumStamina;
  if (!Number.isFinite(initialStamina) || initialStamina < 0) {
    throw new RangeError(
      "initialStamina must be a finite positive or zero number",
    );
  }
  return {
    id,
    label,
    teamId: seed.teamId,
    stamina: Math.min(initialStamina, maximumStamina),
    maximumStamina,
    // Une carte donnée deux fois n'y figure qu'une fois.
    hand: [...new Set(hand)],
    ownCards: [],
  };
}
