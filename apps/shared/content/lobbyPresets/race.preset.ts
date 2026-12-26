import { fixedMapPreset } from "./fixedMapPreset";

const WIDTH = 30;
const HEIGHT = 100;
/** Ligne de départ des deux joueurs. */
const START_ROW = 10;
/** Ligne du sacred-tree, à l'autre bout de la carte. */
const TREE_ROW = 90;

/**
 * Course : deux joueurs partent côte à côte d'un bout d'une carte étroite et
 * longue, vers le seul sacred-tree, à l'autre bout.
 */
export const RACE_PRESET = fixedMapPreset({
  id: "race",
  label: "Race",
  width: WIDTH,
  height: HEIGHT,
  // Les deux séparations d'une largeur coupée en trois.
  spawns: [
    { x: WIDTH / 3, y: START_ROW },
    { x: (2 * WIDTH) / 3, y: START_ROW },
  ],
  sacredTrees: [{ x: WIDTH / 2, y: TREE_ROW }],
});
