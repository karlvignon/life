/** Noms des systèmes de Core, pour les dépendances d'ordre des features. */
export const CORE_SYSTEMS = Object.freeze({
  input: "core.input",
  renderTimer: "core.render-timer",
  frameEnd: "core.frame-end",
  eventFlush: "core.event-flush",
} as const);
