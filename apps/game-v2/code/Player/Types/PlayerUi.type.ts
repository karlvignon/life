import type { PlayerId } from "@/shared/content/players";
import type {
  PlayerEvents,
  PlayerSelectionOption,
  StaminaSnapshot,
} from "@/client/code/Player/Types/PlayerUi.type";
import type { ViewStore } from "../../Core/Utilities/ViewStore";

/**
 * Ce que l'interface du joueur lit et peut demander : qui tient la souris,
 * sa stamina, et la file où demander un autre joueur.
 */
export interface PlayerUi {
  /** Joueurs que ce client peut incarner ; fixés au lancement. */
  readonly options: ReadonlyArray<PlayerSelectionOption>;
  readonly selectedPlayerId: ViewStore<PlayerId>;
  readonly stamina: ViewStore<StaminaSnapshot>;
  readonly events: PlayerEvents;
}
