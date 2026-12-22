/** Noms des systèmes de Core, pour les dépendances d'ordre des features. */
export const CORE_SYSTEMS = Object.freeze({
  input: "core.input",
  gameClock: "core.game-clock",
  simulationStep: "core.simulation-step",
  renderTimer: "core.render-timer",
  frameEnd: "core.frame-end",
} as const);
