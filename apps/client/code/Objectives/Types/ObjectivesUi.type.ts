import type { TeamId } from "@/shared/content/teams";
import type { Message } from "../../Core/I18n/Message";

/** Points d'une équipe : la somme de ceux de ses joueurs. */
export interface TeamScoreLine {
  readonly teamId: TeamId;
  readonly label: Message;
  readonly color: number;
  readonly points: number;
}

/** Tableau des scores, prêt à dessiner. */
export interface ScoreboardView {
  readonly lines: ReadonlyArray<TeamScoreLine>;
  /** Sacred-trees qu'une équipe doit tenir pour gagner. */
  readonly goal: number;
}

/** Ce que la fin de partie dit au joueur. */
export interface MatchBannerView {
  readonly title: Message;
  readonly subtitle: Message;
  /** Couleur de l'équipe gagnante. */
  readonly color: number;
}
