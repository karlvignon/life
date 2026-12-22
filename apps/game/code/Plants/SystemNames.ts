/** Noms des systèmes de Plants, dans l'ordre du pas de simulation. */
export const PLANTS_SYSTEMS = Object.freeze({
  evolution: "plants.evolution",
  growth: "plants.growth",
  birthCompetition: "plants.birth-competition",
  behaviorInheritance: "plants.behavior-inheritance",
  generationMerge: "plants.generation-merge",
  weatherEffects: "plants.weather-effects",
  lifecycle: "plants.lifecycle",
} as const);
