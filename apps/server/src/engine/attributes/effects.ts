import type {
  ActiveModifierEntry,
  ActiveModifierRecord,
  ModifierPlacement,
} from "@/shared/content/activeModifiers";
import { isCellAttributeId } from "@/shared/content/attributes";
import type { EffectDefinition } from "@/shared/content/effects";
import type { EssenceId } from "@/shared/content/essences";
import { indexOf, isInside, touchCell, type CellState } from "../board/board";
import type { MatchState } from "../types";
import {
  addCellModifier,
  addTileModifier,
  removeBoundToSource,
  removeCarriedBy,
  removeCellModifier,
  removeExpired,
  removeTileModifier,
} from "./modifiers";
import { addToBase, applyHeal, applyHit, settleCell } from "./writes";

type WithoutTarget<TEffect> = TEffect extends unknown
  ? Omit<TEffect, "target">
  : never;

/**
 * Effet sur des attributs : tout effet du contenu sauf ceux qui agissent sur
 * le monde. Sa cible relative est déjà résolue par l'appelant (`EffectSite`).
 */
export type AttributeEffect = WithoutTarget<
  Exclude<EffectDefinition, { type: "spawn-essence" | "drop-spore" }>
>;

/** Cellule à l'origine d'un effet. */
export interface EffectSource {
  readonly lifeId: string;
  readonly essenceId: EssenceId;
  readonly x: number;
  readonly y: number;
}

/** Où l'effet s'applique : une case, et la cellule que l'appelant y vise. */
export interface EffectSite {
  readonly x: number;
  readonly y: number;
  readonly cell?: CellState;
}

/** Ce qu'un effet a réellement fait. */
export interface EffectOutcome {
  /** Faux : rien n'a changé (case vide, hors grille, coup absorbé). */
  readonly applied: boolean;
  /**
   * Ce qui a été retenu : dégâts subis, soin reçu, valeur ajoutée à la base.
   * 0 pour un modificateur.
   */
  readonly magnitude: number;
  /** La cellule visée n'a plus de vie : à la règle de mort de l'appelant. */
  readonly lethal: boolean;
  /**
   * Autres cellules que l'effet a laissées sans vie : les gardiens qui ont
   * pris une part du coup. À la règle de mort de l'appelant, elles aussi.
   */
  readonly collateral?: ReadonlyArray<CellState>;
  /**
   * Pose ou retrait de modificateur que l'effet demande. L'appelant décide
   * quand il vaut (`applyModifierChange`) : pendant un pas, à la fin de la
   * résolution en cours.
   */
  readonly change?: ModifierChange;
}

/** Pose ou retrait de modificateur, décidé mais pas encore appliqué. */
export type ModifierChange =
  | {
      readonly type: "add";
      readonly x: number;
      readonly y: number;
      /** Cellule qui le portera ; absente pour un modificateur de case. */
      readonly cell?: CellState;
      readonly record: ActiveModifierRecord;
      readonly placement: ModifierPlacement;
    }
  | {
      readonly type: "remove";
      readonly x: number;
      readonly y: number;
      /** Cellule qui occupait la case quand l'effet a été résolu. */
      readonly lifeId?: string;
      readonly key: string;
      /** Absent : quel qu'en soit l'auteur. */
      readonly authorLifeId?: string;
    };

const NOTHING: EffectOutcome = Object.freeze({
  applied: false,
  magnitude: 0,
  lethal: false,
});

/**
 * Point d'entrée unique des conséquences sur les attributs. Toute règle de
 * jeu (cycle de vie, météo, reproduction) décrit ce qu'elle veut par un effet
 * et le remet ici.
 *
 * Un effet instantané s'applique tout de suite. La pose et le retrait d'un
 * modificateur ne changent rien ici : l'effet les décrit (`change`) et
 * l'appelant les applique quand sa résolution se termine.
 *
 * `source` est la cellule qui applique l'effet ; absente quand il vient du
 * monde (météo, coût d'une naissance). Un coup du monde ne se détourne pas
 * vers un gardien : seul celui d'une cellule le fait (`applyHit`).
 */
export function applyEffect(
  state: MatchState,
  effect: AttributeEffect,
  site: EffectSite,
  source?: EffectSource,
): EffectOutcome {
  if (!isInside(state.board, site.x, site.y)) return NOTHING;
  const { cell } = site;

  switch (effect.type) {
    case "damage": {
      if (!cell) return NOTHING;
      const [taken, ...guards] = applyHit(
        state,
        cell,
        effect.amount,
        source ? "cell" : "world",
      );
      const struck = guards.filter(({ damage }) => damage > 0);
      const collateral = struck
        .filter((guard) => guard.cell.life <= 0)
        .map((guard) => guard.cell);
      return {
        ...instant(cell, taken!.damage > 0, taken!.damage),
        // Un coup entièrement pris par les gardiens a quand même agi.
        applied: taken!.damage > 0 || struck.length > 0,
        ...(collateral.length > 0 && { collateral }),
      };
    }
    case "heal": {
      if (!cell) return NOTHING;
      const magnitude = applyHeal(state, cell, effect.amount);
      return instant(cell, magnitude > 0, magnitude);
    }
    case "attribute:add": {
      if (!cell) return NOTHING;
      const added = addToBase(state, cell, effect.attribute, effect.value);
      return instant(cell, added !== 0, added);
    }
    case "modifier:add": {
      if (!source)
        throw new Error("modifier:add needs the cell that places it");
      const onCell = isCellAttributeId(effect.attribute);
      if (onCell && !cell) return NOTHING;
      const lifetime = effect.lifetime ?? { type: "while-source-alive" };
      return {
        applied: true,
        magnitude: 0,
        lethal: false,
        change: {
          type: "add",
          x: site.x,
          y: site.y,
          cell: onCell ? cell : undefined,
          record: {
            key: effect.key,
            attribute: effect.attribute,
            operation: effect.operation,
            value: effect.value,
            sourceLifeId: source.lifeId,
            sourceEssenceId: source.essenceId,
            sourceX: source.x,
            sourceY: source.y,
          },
          placement: {
            expiresAfterCycle:
              lifetime.type === "cycles"
                ? state.clock.cycle + lifetime.duration
                : null,
            sourceLifeId:
              lifetime.type === "while-source-alive"
                ? source.lifeId
                : undefined,
          },
        },
      };
    }
    case "modifier:remove": {
      const fromSelf = (effect.source ?? "self") === "self";
      if (fromSelf && !source) {
        throw new Error("modifier:remove from self needs a source cell");
      }
      return {
        applied: true,
        magnitude: 0,
        lethal: false,
        change: {
          type: "remove",
          x: site.x,
          y: site.y,
          lifeId: cell?.lifeId,
          key: effect.key,
          authorLifeId: fromSelf ? source!.lifeId : undefined,
        },
      };
    }
  }
}

/**
 * Applique une pose ou un retrait de modificateur. La cellule visée a pu
 * mourir depuis que l'effet a été résolu : elle reçoit quand même son
 * modificateur, que sa mort retire aussitôt après.
 */
export function applyModifierChange(
  state: MatchState,
  change: ModifierChange,
): void {
  const { attributes } = state;
  if (change.type === "remove") {
    removeTileModifier(
      attributes,
      change.x,
      change.y,
      change.key,
      change.authorLifeId,
    );
    if (change.lifeId !== undefined) {
      settleCellsAfterRemoval(
        state,
        removeCellModifier(
          attributes,
          change.lifeId,
          change.key,
          change.authorLifeId,
        ),
      );
    }
    return;
  }
  const { cell } = change;
  if (!cell) {
    addTileModifier(
      attributes,
      change.x,
      change.y,
      change.record,
      change.placement,
    );
    return;
  }
  addCellModifier(attributes, cell.lifeId, change.record, change.placement);
  if (isOnBoard(state, cell)) {
    touchCell(state.board, cell);
    settleCell(state, cell);
  }
}

/**
 * Les modificateurs innés de la cellule viennent de devenir actifs : ses
 * invariants sont rétablis.
 */
export function refreshCell(state: MatchState, cell: CellState): void {
  if (isOnBoard(state, cell)) settleCell(state, cell);
}

/**
 * Cellules qu'un invariant a laissées sans vie depuis le dernier appel, et
 * qui le sont toujours : à la règle de mort de l'appelant. Le signal peut
 * dater : la cellule a pu disparaître ou être soignée.
 */
export function takeDepleted(state: MatchState): CellState[] {
  const { attributes, board } = state;
  const cells: CellState[] = [];
  for (const [lifeId, index] of attributes.depleted) {
    const cell = board.cells.get(index);
    if (cell && cell.lifeId === lifeId && cell.life <= 0) cells.push(cell);
  }
  attributes.depleted.clear();
  return cells;
}

/** Retire les modificateurs échus au cycle courant. */
export function expireModifiers(state: MatchState): void {
  settleCellsAfterRemoval(
    state,
    removeExpired(state.attributes, state.clock.cycle),
  );
}

/**
 * Une cellule disparaît : elle emporte les modificateurs liés à sa vie, où
 * qu'ils soient posés, et ceux qu'elle portait.
 */
export function releaseCellModifiers(state: MatchState, lifeId: string): void {
  const removed = removeBoundToSource(state.attributes, lifeId);
  removeCarriedBy(state.attributes, lifeId);
  settleCellsAfterRemoval(state, removed);
}

/**
 * Conséquences de modificateurs tombés pour les cellules qui les portaient :
 * leurs invariants sont rétablis (une vie maximale qui baisse rabote la vie).
 * Les modificateurs de case ne changent l'état d'aucune cellule.
 */
function settleCellsAfterRemoval(
  state: MatchState,
  removed: ReadonlyArray<ActiveModifierEntry>,
): void {
  const carriers = new Set<string>();
  for (const { target } of removed) {
    if (target.kind === "cell") carriers.add(target.lifeId);
  }
  if (carriers.size === 0) return;
  // Dans l'ordre du plateau : c'est celui dans lequel la règle de mort
  // reprendra les cellules laissées sans vie.
  for (const cell of state.board.cells.values()) {
    if (!carriers.has(cell.lifeId)) continue;
    touchCell(state.board, cell);
    settleCell(state, cell);
  }
}

function instant(
  cell: CellState,
  applied: boolean,
  magnitude: number,
): EffectOutcome {
  return { applied, magnitude, lethal: applied && cell.life <= 0 };
}

function isOnBoard(state: MatchState, cell: CellState): boolean {
  const { board } = state;
  return board.cells.get(indexOf(board, cell.x, cell.y)) === cell;
}
