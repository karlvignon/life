import { defineResource } from "../ECS/ComponentType";

/**
 * Ce que fait le clic de pose sur la carte, lu par Map pour ne pas le
 * prendre pour lui.
 * Propriétaire et seul écrivain : Cards (`registerCardsClient`), qui le tient
 * de sa sélection. Sans Cards, la ressource est absente : rien ne se pose.
 */
export interface PlacementAim {
  /** Une carte est sélectionnée : le clic de pose sur la carte la joue. */
  readonly armed: boolean;
}

export const PlacementAimResource =
  defineResource<PlacementAim>("game.placement-aim");
