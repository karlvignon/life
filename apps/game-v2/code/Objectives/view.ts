import type { GameRuntime } from "@/client/code/Core/Runtime/GameRuntime";
import type {
  MatchBannerView,
  ScoreboardView,
} from "@/client/code/Objectives/Types/ObjectivesUi.type";
import { ViewStore } from "../Core/Utilities/ViewStore";
import { ObjectivesViewResource } from "./Resources/ObjectivesView.resource";
import { ObjectivesHudRenderSystem } from "./Systems/ObjectivesHudRender.system";
import type { ObjectivesUi } from "./Types/ObjectivesUi.type";

/**
 * Tableau des scores et bandeau de fin de partie. Rend ce que l'interface
 * lit ; `Scoreboard` et `MatchBanner` le dessinent.
 */
export function registerObjectivesView(runtime: GameRuntime): ObjectivesUi {
  const ui: ObjectivesUi = {
    scoreboard: new ViewStore<ScoreboardView | null>(null, isSameScoreboard),
    banner: new ViewStore<MatchBannerView | null>(null, isSameBanner),
  };
  runtime
    .addResource(ObjectivesViewResource, { ui })
    .addSystem(new ObjectivesHudRenderSystem());
  return ui;
}

/** Le nom et la couleur d'une équipe ne changent pas : ses points, si. */
function isSameScoreboard(
  previous: ScoreboardView | null,
  next: ScoreboardView | null,
): boolean {
  if (previous === null || next === null) return previous === next;
  return (
    previous.goal === next.goal &&
    previous.lines.length === next.lines.length &&
    previous.lines.every(
      (line, index) =>
        line.teamId === next.lines[index]!.teamId &&
        line.points === next.lines[index]!.points,
    )
  );
}

/** Le titre est l'une de deux phrases fixes : victoire ou défaite. */
function isSameBanner(
  previous: MatchBannerView | null,
  next: MatchBannerView | null,
): boolean {
  if (previous === null || next === null) return previous === next;
  return previous.title === next.title && previous.color === next.color;
}

export { MatchBanner } from "./components/match-banner";
export { Scoreboard } from "./components/scoreboard";
export type { ObjectivesUi } from "./Types/ObjectivesUi.type";
