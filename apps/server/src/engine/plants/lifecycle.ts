import type { BehaviorDefinition } from "@/shared/content/behaviors";
import { createInitialCellState } from "@/shared/content/essenceDefinitions";
import type { CellIndex } from "@/shared/content/map/grid";
import {
  applyEffect,
  applyModifierChange,
  refreshCell,
  releaseCellModifiers,
  takeDepleted,
  type ModifierChange,
} from "../attributes/effects";
import {
  cellAt,
  createCell,
  dropSpore,
  gridOf,
  heritageOf,
  indexOf,
  insertCell,
  isInside,
  removeCell,
  touchCell,
  type CellState,
} from "../board/board";
import { isSilenced } from "../attributes/silence";
import { matchContent } from "../content";
import type { MatchState } from "../types";
import { inheritBehaviorInstances } from "./evolution/inheritance";
import { isAdult } from "./growth";
import {
  collectHookEffects,
  isLifecycleDefinition,
  type LifecycleEffect,
  type LifecycleHookPhase,
} from "./lifecycleEffects";

type Effect = LifecycleEffect<CellState>;

/** Ce que la résolution a décidé et qui ne vaut qu'à sa fin. */
type Pending =
  | { readonly kind: "birth"; readonly cell: CellState }
  | { readonly kind: "death"; readonly cell: CellState }
  | { readonly kind: "modifier"; readonly change: ModifierChange };

/**
 * Résolution des effets de cycle de vie d'un pas : une file d'effets vidée en
 * cascade. Une cellule tuée par un effet déclenche aussitôt ses propres effets
 * de mort, et ne peut plus en recevoir.
 *
 * Un spore déposé l'est tout de suite, sur une case que rien n'occupe ni ne
 * réserve : il n'agit qu'à partir du pas suivant, où une plante peut le
 * faire germer.
 *
 * Trois choses ne valent qu'à la fin (`settle`), dans l'ordre où elles ont
 * été décidées :
 *
 * - une naissance : sa case est prise tout de suite, mais la cellule n'est
 *   ni lisible ni remplaçable pendant la résolution, et ses effets
 *   d'apparition et de naissance attendent le pas suivant ;
 * - une mort : la case est libérée tout de suite, les modificateurs de la
 *   cellule tombent à la fin ;
 * - la pose et le retrait d'un modificateur : il agit à partir du pas
 *   suivant.
 */
export interface LifecycleResolution {
  /** Faux tant que la cellule pousse : seuls ses effets d'apparition agissent. */
  isActive(cell: Readonly<CellState>): boolean;
  /** Vrai pour une cellule tuée pendant cette résolution. */
  isDead(cell: Readonly<CellState>): boolean;
  hasLifecycleBehaviors(cell: Readonly<CellState>): boolean;
  /** Les modificateurs innés de la cellule sont actifs : invariants rétablis. */
  refresh(cell: CellState): void;
  enqueueHooks(phase: LifecycleHookPhase, cell: CellState): void;
  /**
   * Effets d'apparition ou de naissance d'un pouvoir donné à la cellule après
   * les siens : ceux de ce seul comportement.
   */
  enqueueGraft(
    phase: "appear" | "birth",
    cell: CellState,
    behaviorId: string,
  ): void;
  /** Exécute les effets de mort de la cellule puis la retire de sa case. */
  kill(cell: CellState): void;
  /**
   * Tue les cellules qu'un invariant a laissées sans vie. C'est le moteur
   * d'attributs qui en décide : aucune vie n'est comparée à zéro ici.
   */
  killDepleted(): void;
  /** Vide la file d'effets, cascades comprises. */
  drain(): void;
  /** Applique les naissances, les morts et les modificateurs en attente. */
  settle(): void;
}

export function createLifecycleResolution(
  state: MatchState,
): LifecycleResolution {
  const { board } = state;
  const { essences, behaviors } = matchContent(state);
  const cycle = state.clock.cycle;
  const queue: Effect[] = [];
  let cursor = 0;
  const dead = new Set<CellState>();
  /** Cases prises par une naissance de cette résolution. */
  const reserved = new Set<CellIndex>();
  let pending: Pending[] = [];

  const definitionsOf = (
    cell: Readonly<CellState>,
  ): ReadonlyArray<Readonly<BehaviorDefinition>> => [
    ...essences
      .get(cell.essenceId)
      .lifecycleBehaviorIds.map((id) => behaviors.get(id)),
    ...cell.behaviors.flatMap(({ behaviorId }) => {
      const definition = behaviors.find(behaviorId);
      return definition ? [definition] : [];
    }),
  ];

  /**
   * Retire à la cellule ceux de ces comportements qui sont `removeOnCast` et
   * que cette phase déclenche, et les garde pour ses descendantes.
   */
  const spendCast = (
    phase: LifecycleHookPhase,
    cell: CellState,
    triggered: ReadonlyArray<Readonly<BehaviorDefinition>>,
  ): void => {
    const spent = cell.behaviors.filter(({ behaviorId }) => {
      const definition = behaviors.find(behaviorId);
      return (
        definition?.removeOnCast === true &&
        triggered.includes(definition) &&
        collectHookEffects(gridOf(board), phase, [definition], cell, cycle)
          .length > 0
      );
    });
    if (spent.length === 0) return;
    // Avant le retrait : le dernier exemplaire reçu est celui qui se transmet.
    const heritage = heritageOf(cell);
    cell.behaviors = cell.behaviors.filter(
      (instance) => !spent.includes(instance),
    );
    cell.bequest = heritage.filter(
      (instance) => !cell.behaviors.includes(instance),
    );
    touchCell(board, cell);
  };

  const enqueueHooks = (
    phase: LifecycleHookPhase,
    cell: CellState,
    definitions = definitionsOf(cell),
  ): void => {
    // L'apparition est le seul moment qui n'attend pas la taille adulte.
    if (phase !== "appear" && !isAdult(state, cell)) return;
    // Avant le silence : un déclenchement muet épuise le pouvoir aussi.
    spendCast(phase, cell, definitions);
    // Réduite au silence, la cellule n'a plus de pouvoir : aucun de ses
    // effets ne se déclenche, et celui qu'elle manque ne revient pas.
    if (isSilenced(state, cell)) return;
    for (const effect of collectHookEffects(
      gridOf(board),
      phase,
      definitions,
      cell,
      cycle,
    )) {
      queue.push(effect);
    }
  };

  const kill = (cell: CellState): void => {
    if (dead.has(cell) || cellAt(board, cell.x, cell.y) !== cell) return;
    dead.add(cell);
    enqueueHooks("death", cell);
    // La case est libre tout de suite.
    removeCell(board, cell);
    pending.push({ kind: "death", cell });
  };

  /**
   * Effet sur des attributs : la cible est résolue ici (case, cellule encore
   * vivante dans cette cascade), le moteur d'attributs fait le reste.
   */
  const resolveAttributeEffect = (
    resolved: Extract<Effect, { kind: "attribute-effect" }>,
  ): void => {
    const { effect, source, x, y } = resolved;
    // Une source déjà morte ne pose plus de modificateur lié à sa vie.
    if (
      effect.type === "modifier:add" &&
      (effect.lifetime?.type ?? "while-source-alive") ===
        "while-source-alive" &&
      dead.has(source)
    ) {
      return;
    }
    const cell = cellAt(board, x, y);
    const outcome = applyEffect(state, effect, { x, y, cell }, source);
    if (!outcome.applied) return;
    if (outcome.change) {
      pending.push({ kind: "modifier", change: outcome.change });
    }
    if (outcome.lethal && cell) kill(cell);
    // Les gardiens que le coup a vidés meurent après celle qu'ils gardaient.
    for (const guardian of outcome.collateral ?? []) kill(guardian);
  };

  const resolveSpawn = (
    effect: Extract<Effect, { kind: "spawn-cell" }>,
  ): void => {
    if (!isInside(board, effect.x, effect.y)) return;
    const index = indexOf(board, effect.x, effect.y);
    // Une naissance de cette résolution ne peut pas être remplacée.
    if (reserved.has(index)) return;
    const occupant = board.cells.get(index);
    if (occupant) {
      if (effect.collision === "if-empty") return;
      kill(occupant);
    }
    const initial = createInitialCellState(essences.get(effect.essenceId));
    const cell = createCell(
      board,
      {
        x: effect.x,
        y: effect.y,
        essenceId: effect.essenceId,
        life: initial.life,
        maximumLife: initial.maximumLife,
        reproductionPoints: initial.reproductionPoints,
        playerId: effect.source.playerId,
        teamId: effect.source.teamId,
        behaviors: effect.inheritSourceBehaviors
          ? inheritBehaviorInstances(heritageOf(effect.source), behaviors)
          : [],
        origin: "effect",
      },
      cycle,
    );
    reserved.add(index);
    pending.push({ kind: "birth", cell });
  };

  /** Le spore est à l'équipe de la cellule qui le dépose, même déjà morte. */
  const resolveSporeDrop = (
    effect: Extract<Effect, { kind: "drop-spore" }>,
  ): void => {
    if (!isInside(board, effect.x, effect.y)) return;
    // La case d'une naissance de cette résolution est déjà prise.
    if (reserved.has(indexOf(board, effect.x, effect.y))) return;
    dropSpore(board, effect.x, effect.y, effect.source);
  };

  return {
    isActive: (cell) => isAdult(state, cell),
    isDead: (cell) => dead.has(cell as CellState),
    hasLifecycleBehaviors: (cell) =>
      essences.get(cell.essenceId).lifecycleBehaviorIds.length > 0 ||
      cell.behaviors.some(({ behaviorId }) => {
        const definition = behaviors.find(behaviorId);
        return definition !== undefined && isLifecycleDefinition(definition);
      }),
    refresh: (cell) => refreshCell(state, cell),
    enqueueHooks: (phase, cell) => enqueueHooks(phase, cell),
    enqueueGraft(phase, cell, behaviorId) {
      // Perdu à l'apparition, il n'a plus de naissance à jouer.
      if (cell.behaviors.every((carried) => carried.behaviorId !== behaviorId))
        return;
      enqueueHooks(phase, cell, [behaviors.get(behaviorId)]);
    },
    kill,
    killDepleted() {
      for (const cell of takeDepleted(state)) kill(cell);
    },
    drain() {
      const budget = Math.max(1_000, board.width * board.height * 20);
      while (cursor < queue.length) {
        if (cursor >= budget) {
          throw new Error(
            "lifecycle effect cascade exceeded its safety budget",
          );
        }
        const effect = queue[cursor++]!;
        switch (effect.kind) {
          case "spawn-cell":
            resolveSpawn(effect);
            break;
          case "drop-spore":
            resolveSporeDrop(effect);
            break;
          case "attribute-effect":
            resolveAttributeEffect(effect);
            break;
        }
      }
    },
    settle() {
      const decided = pending;
      pending = [];
      for (const entry of decided) {
        switch (entry.kind) {
          case "birth":
            reserved.delete(indexOf(board, entry.cell.x, entry.cell.y));
            insertCell(board, entry.cell);
            break;
          case "death":
            releaseCellModifiers(state, entry.cell.lifeId);
            break;
          case "modifier":
            applyModifierChange(state, entry.change);
            break;
        }
      }
    },
  };
}
