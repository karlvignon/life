import type { LivingCellData } from "../../Core/Contracts/Cell.contract";
import type { PlacementCell, PlacementTemplate } from "../Types/Placement.type";

/** Données complètes de la cellule à poser sur une case. */
export function resolvePlacementCell(
  template: PlacementTemplate,
  cell: PlacementCell,
): LivingCellData {
  return {
    ...template,
    x: cell.x,
    y: cell.y,
    essenceId: cell.essenceId ?? template.essenceId,
    life: cell.life ?? template.life,
    maximumLife: cell.maximumLife ?? template.maximumLife,
    reproductionPoints: cell.reproductionPoints ?? template.reproductionPoints,
    ...(cell.behaviors?.length && {
      behaviors: mergeBehaviors(template, cell.behaviors),
    }),
  };
}

function mergeBehaviors(
  template: PlacementTemplate,
  cellBehaviors: NonNullable<PlacementTemplate["behaviors"]>,
): NonNullable<PlacementTemplate["behaviors"]> {
  const overridden = new Set(cellBehaviors.map(({ behaviorId }) => behaviorId));
  // Un gabarit décrit par simples identifiants garde les siens, sans budget
  // d'héritage.
  const inherited =
    template.behaviors ??
    (template.behaviorIds ?? []).map((behaviorId) => ({
      behaviorId,
      inheritanceRemaining: 0,
    }));
  return [
    ...inherited.filter(({ behaviorId }) => !overridden.has(behaviorId)),
    ...cellBehaviors,
  ];
}
