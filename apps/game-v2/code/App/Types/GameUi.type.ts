import type { CardsUi } from "../../Cards/view";
import type { DevToolsUi } from "../../DevTools/view";
import type { MapUi } from "../../Map/view";
import type { ObjectivesUi } from "../../Objectives/view";
import type { PlayerUi } from "../../Player/view";
import type { WeatherUi } from "../../Weather/view";

/**
 * Ce que l'interface de la partie lit et peut demander, feature par
 * feature. `registerGamePresentation` le compose ; `GameScreen` le dessine.
 */
export interface GameUi {
  readonly map: MapUi;
  readonly weather: WeatherUi;
  readonly player: PlayerUi;
  readonly cards: CardsUi;
  readonly objectives: ObjectivesUi;
  /** Le panneau de debug ; `null` quand la partie est lancée sans lui. */
  readonly devTools: DevToolsUi | null;
}
