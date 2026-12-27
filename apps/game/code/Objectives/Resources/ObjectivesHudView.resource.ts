import type { Container } from "pixi.js";
import { defineResource } from "@/client/code/Core/ECS/ComponentType";
import type { MatchBannerRenderer } from "../Rendering/MatchBanner.renderer";
import type { ScoreboardRenderer } from "../Rendering/Scoreboard.renderer";

export interface ObjectivesHudView {
  readonly layer: Container;
  readonly scoreboard: ScoreboardRenderer;
  readonly banner: MatchBannerRenderer;
  renderedScreenRevision: number;
}

export const ObjectivesHudViewResource = defineResource<ObjectivesHudView>(
  "objectives.hud-view",
);
