/** Noms des systèmes de Map dont d'autres features dépendent pour leur ordre. */
export const MAP_SYSTEMS = Object.freeze({
  gridLayout: "map.grid-layout",
  hoverInput: "map.hover-input",
  sporesExtraction: "map.spores-extraction",
  waypointInput: "map.waypoint-input",
  waypointExtraction: "map.waypoint-extraction",
} as const);
