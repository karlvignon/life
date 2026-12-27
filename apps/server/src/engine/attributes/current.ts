import {
  tileAttributeBase,
  type AttributeId,
  type TileAttributeId,
} from "@/shared/content/attributes";
import { innateModifiers } from "@/shared/content/behaviors";
import {
  aggregateAttribute,
  type ModifierDefinition,
} from "@/shared/content/modifiers";
import type { CellState } from "../board/board";
import { matchContent } from "../content";
import { isAdult } from "../plants/growth";
import type { MatchState } from "../types";
import { modifiersAt, modifiersOfCell } from "./modifiers";

/**
 * Seul chemin de lecture des attributs : toute règle qui a besoin d'une
 * valeur « modificateurs appliqués » passe par ici.
 *
 * Les modificateurs d'une cellule viennent de deux origines :
 *
 * - innés : ceux des comportements `cell.modifiers` de son essence et des
 *   siens, sans effet tant qu'elle pousse ;
 * - actifs : posés par un effet, sur elle pour un attribut de cellule, sur sa
 *   case pour un attribut de case.
 *
 * Une ressource (`life`, `reproductionPoints`) ne reçoit aucun modificateur :
 * sa valeur courante est sa base. La base d'un attribut de case est la météo
 * en vigueur, ou 0 pour ceux qu'elle ne porte pas (`guard`, `silence`).
 */
export function currentAttribute(
  state: MatchState,
  cell: Readonly<CellState>,
  attribute: AttributeId,
): number {
  switch (attribute) {
    case "life":
      return cell.life;
    case "reproductionPoints":
      return cell.reproductionPoints;
    case "maximumLife":
      return aggregateAttribute(
        attribute,
        cell.maximumLife,
        cellModifiers(state, cell),
      );
    case "damageResistance":
    case "seedRange":
      // Pas de base stockée : elle vaut 0.
      return aggregateAttribute(attribute, 0, cellModifiers(state, cell));
    case "degrees":
    case "windStrength":
    case "guard":
    case "silence":
      return currentTileAttribute(state, cell.x, cell.y, attribute);
  }
}

/** Valeur courante d'un attribut de case, cellule ou non. */
export function currentTileAttribute(
  state: MatchState,
  x: number,
  y: number,
  attribute: TileAttributeId,
): number {
  return aggregateAttribute(
    attribute,
    tileAttributeBase(attribute, state.weather.snapshot),
    modifiersAt(state.attributes, x, y),
  );
}

/**
 * Modificateurs innés de la cellule, tous attributs confondus : aucun tant
 * qu'elle pousse.
 */
export function innateModifiersOf(
  state: MatchState,
  cell: Readonly<CellState>,
): ReadonlyArray<Readonly<ModifierDefinition>> {
  if (!isAdult(state, cell)) return [];
  const { essences, behaviors } = matchContent(state);
  return innateModifiers([
    ...essences
      .get(cell.essenceId)
      .modifierBehaviorIds.map((id) => behaviors.get(id)),
    ...cell.behaviors.flatMap(({ behaviorId }) => {
      const definition = behaviors.find(behaviorId);
      return definition ? [definition] : [];
    }),
  ]);
}

/** Innés d'abord, actifs ensuite : l'ordre de la somme est celui-là. */
function cellModifiers(
  state: MatchState,
  cell: Readonly<CellState>,
): ReadonlyArray<Readonly<ModifierDefinition>> {
  return [
    ...innateModifiersOf(state, cell),
    ...modifiersOfCell(state.attributes, cell.lifeId),
  ];
}
