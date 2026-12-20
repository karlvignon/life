import type { EventBus } from "../../Core/Infrastructure/EventBus";
import type { GameEventMap } from "../../Core/Types/GameEvents.type";
import { SeasonsManager } from "../Model/SeasonManager";
import {
  DEFAULT_SEASON_DURATION_IN_CYCLES,
  DEFAULT_SEASONS,
  type SeasonConfig,
} from "../constants";

export class SeasonSystem {
  private readonly model: SeasonsManager;

  constructor(
    private readonly gameEventBus: EventBus,
    config: SeasonConfig = {},
  ) {
    this.model = new SeasonsManager(
      config.seasons ?? DEFAULT_SEASONS,
      config.seasonDurationInCycles ?? DEFAULT_SEASON_DURATION_IN_CYCLES,
    );

    this.syncToCycle(0);
  }

  syncToCycle(cycle: number): void {
    const transition = this.model.syncToCycle(cycle);
    if (!transition) {
      return;
    }
    this.emitSeasonProgressed(transition);
  }

  render(): void {}

  destroy(): void {}

  private emitSeasonProgressed(
    transition: NonNullable<ReturnType<SeasonsManager["syncToCycle"]>>,
  ): void {
    this.gameEventBus.emit<GameEventMap["game:season-progressed"]>(
      "game:season-progressed",
      {
        currentCycle: transition.currentCycle,
        currentSeason: {
          name: transition.currentSeason.name,
          windStrenghRange: transition.currentSeason.windStrenghRange,
          degreeRange: transition.currentSeason.degreeRange,
        },
        nextSeason: {
          name: transition.nextSeason.name,
          windStrenghRange: transition.nextSeason.windStrenghRange,
          degreeRange: transition.nextSeason.degreeRange,
        },
        progress: transition.progress,
      },
    );
  }
}
