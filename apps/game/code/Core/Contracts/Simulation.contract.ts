import { defineResource } from "../ECS/ComponentType";
import type { World } from "../ECS/World";
import { defineFrameEvents } from "../Events/FrameEvents";

/**
 * Pas de simulation de la frame.
 *
 * Propriétaire : Core. `cycle` est écrit par `core.game-clock`, `active` par
 * `core.simulation-step` ; toutes les autres features les lisent.
 */
export interface SimulationStep {
  /** Dernier cycle produit par l'horloge ; 0 avant le premier. */
  cycle: number;
  /** Vrai pendant la seule frame qui exécute le pas de ce cycle. */
  active: boolean;
  /** Dernier cycle dont le pas a été ouvert. */
  steppedCycle: number;
}

export function createSimulationStep(): SimulationStep {
  return { cycle: 0, active: false, steppedCycle: 0 };
}

export const SimulationStepResource = defineResource<SimulationStep>(
  "core.simulation-step",
);

export type SimulationControlMap = {
  /** Vitesse demandée, en cycles par seconde ; bornée par l'horloge. */
  "simulation:set-speed": { stepsPerSecond: number };
};

/**
 * Intentions de pilotage de la simulation, lues par `core.game-clock`, seul
 * écrivain de la vitesse.
 */
export const SimulationControlEvents = defineFrameEvents<SimulationControlMap>(
  "core.simulation-control",
);

/**
 * Condition d'exécution des systèmes qui ne tournent qu'une fois par cycle :
 * `readonly runIf = simulationStepActive`.
 */
export function simulationStepActive(world: World): boolean {
  return world.resources.tryGet(SimulationStepResource)?.active ?? false;
}

/**
 * Étapes nommées de la phase PreSimulation, dans l'ordre. Un système s'y
 * place par `priority` ; à l'intérieur d'une étape, l'ordre se déclare par
 * `after` / `before`. Aucune feature n'écrit de priorité numérique en dur.
 */
export const PreSimulationStage = Object.freeze({
  /** Horloge : produit le cycle de la frame. */
  Clock: -100,
  /** Porte de pas : cette frame exécute-t-elle un pas de simulation ? */
  Step: -95,
  /** Monde ambiant : saison, puis météo. */
  Environment: -80,
  /** Entretien : récupération de stamina, expiration des modificateurs. */
  Upkeep: -50,
  /** Commandes de jeu : pose, vidage, consommation des cartes. */
  Commands: 0,
} as const);
