import type { GameDataConfig } from "../Components/GameState.component";
import type { GameControlsConfig } from "../Types/Controls.type";
import type { GameOptionsConfig } from "../Systems/GameOptions.system";
import type { DevOptions } from "../Systems/DevUI.system";
import type { MapConfig } from "../../Map/main";
import type { PlayerConfig } from "../../Player/main";
import type { SeasonConfig } from "../../Season/main";

export interface GameConfig {
  map?: MapConfig;
  gameOptions?: GameOptionsConfig;
  devOptions?: DevOptions;
  season?: SeasonConfig;
  gameData?: GameDataConfig;
  player?: PlayerConfig;
  controls?: GameControlsConfig;
}
