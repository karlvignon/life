import { defineResource } from "../ECS/ComponentType";
import { defineFrameEvents } from "../Events/FrameEvents";

/**
 * Pas de simulation de la frame.
 *
 * Propriétaire : Core. `cycle` est le dernier cycle reçu du serveur, écrit
 * par la réplication (`applySimulationClock`) ; toutes les autres features
 * le lisent. Le client n'ouvre aucun pas.
 */
export interface SimulationStep {
  /** Dernier cycle reçu du serveur ; 0 avant le premier. */
  cycle: number;
}

export function createSimulationStep(): SimulationStep {
  return { cycle: 0 };
}

export const SimulationStepResource = defineResource<SimulationStep>(
  "core.simulation-step",
);

export type SimulationControlMap = {
  /** Vitesse demandée, en cycles par seconde ; bornée par l'horloge. */
  "simulation:set-speed": { stepsPerSecond: number };
};

/**
 * Intentions de pilotage de la simulation, lues par `net.command-uplink`,
 * qui en fait une commande : le serveur seul change la vitesse.
 */
export const SimulationControlEvents = defineFrameEvents<SimulationControlMap>(
  "core.simulation-control",
);

/**
 * Étapes nommées de la phase PreSimulation, dans l'ordre. Un système s'y
 * place par `priority` ; à l'intérieur d'une étape, l'ordre se déclare par
 * `after` / `before`. Aucune feature n'écrit de priorité numérique en dur.
 */
export const PreSimulationStage = Object.freeze({
  /** Horloge : le cycle reçu du serveur (`net.replication-apply`). */
  Clock: -100,
  /** Monde ambiant : saison du cycle reçu. */
  Environment: -80,
  /** Commandes de jeu : envoi au serveur (`net.command-uplink`). */
  Commands: 0,
} as const);
