import type { CellState } from "../board/board";
import { createLifecycleResolution } from "../plants/lifecycle";
import type { MatchState } from "../types";

/**
 * Exécute les effets de cycle de vie, puis la règle de mort.
 *
 * - Effets d'apparition : une fois, au premier pas qui trouve la cellule sur la
 *   carte, ou qui suit la greffe d'un pouvoir.
 * - Effets de naissance : à chaque pas, pour les nouveau-nés.
 * - Effets de naissance d'un pouvoir greffé par une carte : à chaque pas, une
 *   fois, sur la cellule déjà née.
 * - Effets de cycle et de mort : uniquement le pas où un cycle s'ouvre.
 *
 * Une cellule qui pousse encore n'a que ses effets d'apparition : ses effets de cycle et de
 * mort sont ignorés, et ses effets de naissance attendent sa taille adulte.
 *
 * Les effets sont résolus en cascade : une cellule tuée par des dégâts
 * déclenche immédiatement ses propres effets de mort.
 *
 * Ce système est la seule règle de mort : il tue la cellule qu'un effet
 * laisse sans vie, celles que l'évolution et la météo ont condamnées, et
 * celles qu'un invariant d'attribut a vidées (vie maximale tombée à zéro).
 */
export function lifecycleSystem(state: MatchState): void {
  const { board, plants, attributes } = state;
  const cycleOpened = state.clock.cycleOpened;
  const newborns: CellState[] = [];
  for (const cell of board.cells.values()) {
    if (cell.newborn) newborns.push(cell);
  }
  if (
    !cycleOpened &&
    newborns.length === 0 &&
    plants.grafts.length === 0 &&
    attributes.depleted.size === 0
  ) {
    return;
  }

  const resolution = createLifecycleResolution(state);

  if (cycleOpened) {
    // Seules les cellules déjà vivantes au début du cycle reçoivent leurs
    // effets de cycle : les naissances de ce pas attendent le suivant.
    const { cycle } = state.clock;
    const sources: CellState[] = [];
    for (const cell of board.cells.values()) {
      if (cell.bornAtCycle >= cycle) continue;
      if (resolution.hasLifecycleBehaviors(cell)) sources.push(cell);
    }
    for (const cell of sources) resolution.enqueueHooks("cycle", cell);
    resolution.drain();
  }

  // Une cellule qui apparaît joue tous ses pouvoirs, celui d'une greffe reçue
  // au même pas compris : la greffe n'agit seule que sur une cellule déjà là.
  for (const graft of plants.grafts) {
    if (graft.appeared) continue;
    graft.appeared = true;
    const cell = board.cells.get(graft.index);
    if (cell?.lifeId === graft.lifeId && !cell.appearing) {
      resolution.enqueueGraft("appear", cell, graft.behaviorId);
    }
  }
  for (const cell of newborns) {
    if (!cell.appearing) continue;
    if (!resolution.isDead(cell)) resolution.enqueueHooks("appear", cell);
    cell.appearing = false;
  }
  // Résolus avant les naissances : une cellule qu'ils tuent n'en a plus.
  resolution.drain();

  // Avant les nouveau-nés : la naissance d'une cellule greffée le pas où elle
  // apparaît déclenche tous ses pouvoirs, celui-là compris.
  plants.grafts = plants.grafts.filter(({ index, lifeId, behaviorId }) => {
    const cell = board.cells.get(index);
    if (!cell || cell.lifeId !== lifeId || cell.newborn) return false;
    if (!resolution.isActive(cell)) return true;
    resolution.enqueueGraft("birth", cell, behaviorId);
    return false;
  });

  for (const cell of newborns) {
    if (!resolution.isDead(cell)) {
      // Née adulte : ses modificateurs innés agissent déjà. Celle qui pousse
      // est reprise par `growthSystem` à sa taille adulte.
      if (resolution.isActive(cell)) resolution.refresh(cell);
      if (resolution.hasLifecycleBehaviors(cell)) {
        // Tant qu'elle pousse, la cellule reste un nouveau-né : ses effets
        // de naissance se déclenchent quand elle atteint sa taille adulte.
        if (!resolution.isActive(cell)) continue;
        resolution.enqueueHooks("birth", cell);
      }
    }
    cell.newborn = false;
  }
  resolution.drain();

  if (cycleOpened) {
    // Condamnées par l'évolution ou la météo : leurs effets de mort
    // s'exécutent ici, puis elles disparaissent.
    for (const index of plants.condemned) {
      const cell = board.cells.get(index);
      if (cell) resolution.kill(cell);
    }
    plants.condemned.clear();
    resolution.drain();
  }

  resolution.killDepleted();
  resolution.drain();

  resolution.settle();
}
