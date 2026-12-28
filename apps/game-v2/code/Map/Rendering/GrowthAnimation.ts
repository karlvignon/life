/** Une plante qui vient de naître sort de la dalle à sa plus petite taille. */
const BIRTH_RATIO = 0;

/** La pousse d'une plante, telle qu'une mise à jour la donne. */
export interface GrowthStep {
  /** Part de la taille adulte atteinte à ce cycle. */
  readonly growthRatio: number;
  /** Part qu'elle aura atteinte au cycle suivant. */
  readonly nextGrowthRatio: number;
}

interface GrowthState {
  /** La dernière part reçue : elle ne recule que pour une autre plante. */
  received: number;
  /** La part dessinée. */
  drawn: number;
  target: number;
  /** Cycles qui restent pour atteindre `target`. */
  remainingCycles: number;
}

/**
 * La taille dessinée de chaque plante. Le jeu la fait grandir d'un coup à
 * chaque cycle ; ici elle avance à chaque frame vers sa taille du cycle
 * suivant, et l'atteint quand ce cycle arrive. Une plante a donc sa taille
 * adulte à l'écran au moment où elle devient adulte.
 *
 * Du temps seul, compté en cycles : la scène applique les tailles rendues.
 * Une plante est désignée par l'index de sa case.
 */
export class GrowthAnimation {
  private readonly states = new Map<number, GrowthState>();
  /** Les plantes dont la taille dessinée bouge encore. */
  private readonly moving = new Set<number>();

  /** Nombre de plantes dont la taille dessinée bouge encore. */
  get movingCount(): number {
    return this.moving.size;
  }

  /**
   * Prend la pousse reçue de cette plante ; rend la part à dessiner.
   * `alreadyThere` : la plante était là avant le premier affichage, elle ne
   * naît pas sous les yeux du joueur.
   */
  update(index: number, step: GrowthStep, alreadyThere = false): number {
    const known = this.states.get(index);
    const target = Math.max(step.growthRatio, step.nextGrowthRatio);
    // Plus petite qu'avant : une autre plante a pris la case entre-temps.
    if (known && step.growthRatio >= known.received) {
      known.received = step.growthRatio;
      // Même cycle (sa vie a changé, par exemple) : l'animation continue.
      if (target !== known.target) {
        known.target = target;
        known.remainingCycles = 1;
        this.moving.add(index);
      }
      return known.drawn;
    }
    // Adulte dès son apparition : rien à animer.
    const adult = step.growthRatio >= 1;
    const drawn = adult || alreadyThere ? step.growthRatio : BIRTH_RATIO;
    this.states.set(index, {
      received: step.growthRatio,
      drawn,
      target,
      remainingCycles: 1,
    });
    if (drawn < target) this.moving.add(index);
    else this.moving.delete(index);
    return drawn;
  }

  /** Oublie cette plante : la prochaine sur sa case naîtra. */
  remove(index: number): void {
    this.states.delete(index);
    this.moving.delete(index);
  }

  /** Oublie toutes les plantes qui ne sont pas dans `indices`. */
  retain(indices: ReadonlySet<number>): void {
    for (const index of this.states.keys()) {
      if (!indices.has(index)) this.remove(index);
    }
  }

  /**
   * Fait passer ce nombre de cycles, en général bien moins d'un ; annonce la
   * nouvelle part de chaque plante qui a grandi.
   */
  advance(cycles: number, onGrowth: (index: number, ratio: number) => void) {
    if (!(cycles > 0)) return;
    for (const index of this.moving) {
      const state = this.states.get(index)!;
      if (cycles >= state.remainingCycles) {
        state.drawn = state.target;
        state.remainingCycles = 0;
        this.moving.delete(index);
      } else {
        state.drawn +=
          ((state.target - state.drawn) * cycles) / state.remainingCycles;
        state.remainingCycles -= cycles;
      }
      onGrowth(index, state.drawn);
    }
  }
}
