import { SimulationStepResource } from "../Contracts/Simulation.contract";
import type { World } from "../ECS/World";
import { SimulationSpeedResource } from "./RuntimeResources";

/**
 * Horloge de simulation telle qu'elle se réplique : le cycle courant et la
 * vitesse en vigueur. Les bornes de vitesse viennent de la configuration de
 * la partie, identique des deux côtés.
 */
export interface SimulationClockState {
  readonly cycle: number;
  readonly stepsPerSecond: number;
}

/**
 * Aligne l'horloge d'une réplique sur celle de l'autorité. Une réplique ne
 * produit aucun cycle : elle reçoit le numéro du dernier.
 */
export function applySimulationClock(
  world: World,
  { cycle, stepsPerSecond }: SimulationClockState,
): void {
  world.resources.get(SimulationStepResource).cycle = cycle;
  world.resources.get(SimulationSpeedResource).stepsPerSecond = stepsPerSecond;
}
