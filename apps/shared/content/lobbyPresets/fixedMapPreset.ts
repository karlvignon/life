import type { CellOffset } from "../map/grid";
import { fixedPlacement } from "../matchLayout";
import type { LobbyPreset, LobbyPresetSettings } from "./LobbyPreset";

/** Une carte dessinée d'avance : sa taille et les cases de ses fixtures. */
export interface FixedMap {
  readonly id: string;
  readonly label: string;
  readonly width: number;
  readonly height: number;
  /** Un spawn par joueur, dans l'ordre des places. */
  readonly spawns: ReadonlyArray<Readonly<CellOffset>>;
  readonly sacredTrees: ReadonlyArray<Readonly<CellOffset>>;
  /** Joueurs par équipe ; 1 par défaut : chacun pour soi. */
  readonly playersPerTeam?: number;
  /** Sacred-trees à tenir pour gagner ; tous par défaut. */
  readonly sacredTreesToWin?: number;
  /** Les autres réglages qu'elle veut décider, comme la stamina. */
  readonly settings?: Readonly<Partial<LobbyPresetSettings>>;
}

/**
 * Fabrique le preset d'une carte dessinée d'avance. La taille, l'effectif et
 * le nombre de sacred-trees se déduisent du dessin : ils ne s'écrivent
 * qu'une fois, et ne peuvent pas le contredire.
 */
export function fixedMapPreset({
  id,
  label,
  width,
  height,
  spawns,
  sacredTrees,
  playersPerTeam = 1,
  sacredTreesToWin = sacredTrees.length,
  settings = {},
}: FixedMap): LobbyPreset {
  if (spawns.length % playersPerTeam !== 0) {
    throw new RangeError(
      `preset ${id}: ${spawns.length} spawns do not make teams of ${playersPerTeam}`,
    );
  }
  return Object.freeze<LobbyPreset>({
    id,
    label,
    settings: Object.freeze({
      ...settings,
      gridWidth: width,
      gridHeight: height,
      teamCount: spawns.length / playersPerTeam,
      playersPerTeam,
      sacredTreeCount: sacredTrees.length,
      sacredTreesToWin,
    }),
    fixtures: {
      spawns: { place: fixedPlacement(spawns) },
      sacredTrees: {
        count: sacredTrees.length,
        place: fixedPlacement(sacredTrees),
      },
    },
  });
}
