import type {
  MatchBannerView,
  ScoreboardView,
} from "@/client/code/Objectives/Types/ObjectivesUi.type";
import type { ViewStore } from "../../Core/Utilities/ViewStore";

/** Ce que l'interface des objectifs lit : les scores et la fin de partie. */
export interface ObjectivesUi {
  /** `null` : la partie n'a pas d'objectif. */
  readonly scoreboard: ViewStore<ScoreboardView | null>;
  /** `null` tant que personne n'a gagné. */
  readonly banner: ViewStore<MatchBannerView | null>;
}
