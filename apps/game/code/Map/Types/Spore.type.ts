import type { CellIndex } from "@/server/src/content/grid";
import type { PlayerId } from "@/server/src/content/players";
import type { TeamId } from "@/server/src/content/teams";

/**
 * Un spore de la carte, tel que l'autorité l'envoie : sa case, et le joueur
 * dont la plante l'a déposé. Il est à l'équipe de ce joueur.
 */
export interface SporeRecord {
  readonly x: number;
  readonly y: number;
  readonly playerId: PlayerId;
  readonly teamId: TeamId;
}

/** Spores apparus ou remplacés, et cases qui n'en portent plus. */
export interface SporeChanges {
  readonly upserts: ReadonlyArray<SporeRecord>;
  /** Index (`packIndex`) des cases dont le spore a disparu. */
  readonly removed: ReadonlyArray<CellIndex>;
}

/** Un spore à dessiner : aucune référence au monde ECS côté rendu. */
export interface SporeVisualState {
  readonly x: number;
  readonly y: number;
  readonly color: number;
}

export interface SporesSnapshot {
  readonly spores: ReadonlyArray<SporeVisualState>;
}
