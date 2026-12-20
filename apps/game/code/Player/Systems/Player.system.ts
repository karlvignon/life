import { Application, Container, Rectangle } from "pixi.js";
import type { PlacementActor, PlayerId } from "@/shared/contracts/Player";
import type { TeamResolver } from "@/shared/contracts/Team";
import { Player } from "../Model/Player";
import { createTypedEventBus } from "../../Core/Infrastructure/TypedEventBus";
import type { PlayerEventMap } from "../Types/PlayerUi.type";
import { PlayerRoster } from "../Model/PlayerRoster";
import { PlayerSelectorRenderer } from "../Rendering/PlayerSelector.renderer";
import { StaminaRenderer } from "../Rendering/Stamina.renderer";
import type {
  PlayerConfig,
  PlayerSelectionOption,
} from "../Types/PlayerUi.type";

export class PlayerSystem implements PlacementActor {
  private readonly uiRoot = new Container();
  private readonly model: PlayerRoster;
  private readonly events = createTypedEventBus<PlayerEventMap>();
  private readonly staminaView = new StaminaRenderer();
  private readonly selectorView: PlayerSelectorRenderer;

  private readonly onResize = (): void => {
    this.layout();
  };

  constructor(
    private readonly app: Application,
    private readonly staminaRecoveryPerSecond: number,
    configs: PlayerConfig | ReadonlyArray<PlayerConfig>,
    teamResolver: TeamResolver,
  ) {
    const rosterConfigs = Array.isArray(configs) ? configs : [configs];
    this.model = new PlayerRoster(rosterConfigs);
    this.selectorView = new PlayerSelectorRenderer(
      this.createSelectionOptions(teamResolver),
      this.events,
    );
    this.uiRoot.label = "playerUiRoot";
    this.uiRoot.addChild(this.selectorView, this.staminaView);
    this.app.stage.addChild(this.uiRoot);

    this.events.on("player:select", ({ playerId }) => {
      if (this.model.selectPlayer(playerId)) {
        this.render();
      }
    });

    this.layout();
    this.render();
    window.addEventListener("resize", this.onResize);
  }

  update(dtMs: number): void {
    if (!Number.isFinite(dtMs) || dtMs < 0) {
      return;
    }

    this.model.recoverStamina(this.staminaRecoveryPerSecond * (dtMs / 1_000));
  }

  render(): void {
    const player = this.model.getSelectedPlayer();
    this.staminaView.syncFromModel(player);
    this.selectorView.syncSelectedPlayer(player.getId());
  }

  trySpendStamina(cost: number): boolean {
    return this.model.getSelectedPlayer().trySpendStamina(cost);
  }

  canSpendStamina(cost: number): boolean {
    return this.model.getSelectedPlayer().canSpendStamina(cost);
  }

  getPlayerId(): PlayerId {
    return this.model.getSelectedPlayer().getId();
  }

  getPlayer(): Player {
    return this.model.getSelectedPlayer();
  }

  getPlayers(): ReadonlyArray<Player> {
    return this.model.getPlayers();
  }

  getUiRoot(): Container {
    return this.uiRoot;
  }

  destroy(): void {
    window.removeEventListener("resize", this.onResize);
    this.events.destroy();
    this.uiRoot.removeChild(this.selectorView, this.staminaView);
    this.selectorView.destroy();
    this.staminaView.destroy();
    this.uiRoot.destroy();
    this.app.stage.removeChild(this.uiRoot);
  }

  private layout(): void {
    const width = this.app.screen.width;
    const height = this.app.screen.height;
    this.uiRoot.hitArea = new Rectangle(0, 0, width, height);
    this.selectorView.layoutWithinParent({ width, height });
    this.staminaView.layoutWithinParent({ width, height });
    this.app.stage.addChild(this.uiRoot);
  }

  private createSelectionOptions(
    teamResolver: TeamResolver,
  ): PlayerSelectionOption[] {
    return this.model.getPlayers().map((player) => {
      const team = teamResolver.getPlayerTeam(player.getId());
      if (!team) {
        throw new Error(`Player ${player.getId()} must belong to a team`);
      }

      return {
        id: player.getId(),
        label: player.getLabel(),
        teamId: team.id,
        teamLabel: team.label,
        teamColor: team.color,
      };
    });
  }
}
