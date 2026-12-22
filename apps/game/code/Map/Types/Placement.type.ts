import type { LivingCellData } from "../../Core/Contracts/Cell.contract";

/** Ce que toutes les cases d'une pose ont en commun. Donnée sérialisable. */
export type PlacementTemplate = Omit<LivingCellData, "x" | "y" | "lifeId">;

/**
 * Case visée par une pose. Ses champs facultatifs remplacent, pour elle seule,
 * ceux du gabarit : un même motif peut ainsi mêler plusieurs essences.
 */
export interface PlacementCell extends Partial<
  Pick<
    PlacementTemplate,
    "essenceId" | "life" | "maximumLife" | "reproductionPoints"
  >
> {
  readonly x: number;
  readonly y: number;
  /**
   * Comportements de cette seule case. Ils s'ajoutent à ceux du gabarit et
   * remplacent celui de même identifiant.
   */
  readonly behaviors?: PlacementTemplate["behaviors"];
}

/** Demande de pose d'un motif : des cases et leur gabarit, rien d'autre. */
export interface PlacementRequest {
  readonly cells: ReadonlyArray<PlacementCell>;
  readonly template: PlacementTemplate;
  /**
   * "seeding" applique les règles d'une pose de joueur (portée de semis ou
   * semis à l'aveugle) ; "free" ne vérifie que la géométrie.
   */
  readonly rules?: "free" | "seeding";
}

/** Réponse de Map à une demande : acceptée en entier, ou refusée en entier. */
export interface PlacementResult {
  readonly accepted: boolean;
  readonly reason?: string;
}
