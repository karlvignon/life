import type { Container } from "pixi.js";
import { defineResource } from "../../Core/ECS/ComponentType";
import type { EntityId } from "../../Core/ECS/EntityId";
import type { PlayerSelectorRenderer } from "../Rendering/PlayerSelector.renderer";
import type { StaminaRenderer } from "../Rendering/Stamina.renderer";

export interface PlayerHudView {
  readonly layer: Container;
  readonly selector: PlayerSelectorRenderer;
  readonly stamina: StaminaRenderer;
  renderedPlayer: EntityId | null;
  renderedStamina: number;
  renderedScreenRevision: number;
}

export const PlayerHudViewResource =
  defineResource<PlayerHudView>("player.hud-view");
