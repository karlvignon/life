export interface SimulationSpeedConfig {
  minSpeed?: number;
  maxSpeed?: number;
  initialSpeed?: number;
}

export const DEFAULT_MIN_SPEED = 0;
export const DEFAULT_MAX_SPEED = 10;
export const DEFAULT_SPEED = 1;

/** Fréquence de la simulation qui fait autorité, en pas par seconde. */
export const SIMULATION_TICK_RATE = 20;
/**
 * Durée d'un pas de simulation, en millisecondes. L'autorité n'avance jamais
 * d'une autre durée : c'est ce qui rend une partie rejouable à l'identique.
 */
export const SIMULATION_TICK_MS = 1000 / SIMULATION_TICK_RATE;
