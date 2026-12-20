import type { PlayerId } from "@/shared/contracts/Player";
import type { MapComponent } from "./Components/Map.component";
import type { Essence } from "../Plants/Components/Essences/Essence.component";
import type { TileProvenance } from "./Types/Map.type";
import type { PlaceableRotation } from "../Cards/Model/Placeable";

export const TEST_PLAYER_ID: PlayerId = "test-player";
export const OTHER_TEST_PLAYER_ID: PlayerId = "other-test-player";

export const TEST_PROVENANCE: TileProvenance = Object.freeze({
  kind: "player-placement",
  playerId: TEST_PLAYER_ID,
});

export const OTHER_TEST_PROVENANCE: TileProvenance = Object.freeze({
  kind: "player-placement",
  playerId: OTHER_TEST_PLAYER_ID,
});

export function setTestCellAlive(
  model: MapComponent,
  x: number,
  y: number,
  essence: Essence,
  provenance: TileProvenance = TEST_PROVENANCE,
  rotation: PlaceableRotation = 0,
) {
  return model.setCellAlive(x, y, essence, provenance, [], rotation);
}

export function placeTestCells(
  model: MapComponent,
  cells: ReadonlyArray<{ x: number; y: number }>,
  essence: Essence,
  provenance: TileProvenance = TEST_PROVENANCE,
  rotation: PlaceableRotation = 0,
) {
  return model.placeCells(cells, essence, provenance, [], rotation);
}
