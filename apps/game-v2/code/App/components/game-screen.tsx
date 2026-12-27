import {
  CardCreatorDialog,
  CardHand,
  HandControls,
  PlayNotice,
} from "../../Cards/view";
import { DevBehaviorsPanel, DevToolsPanel } from "../../DevTools/view";
import { TileInfoPanel } from "../../Map/view";
import { MatchBanner, Scoreboard } from "../../Objectives/view";
import { PlayerSelector, StaminaGauge } from "../../Player/view";
import { WeatherPanel } from "../../Weather/view";
import type { GameUi } from "../Types/GameUi.type";

interface GameScreenProps {
  readonly ui: GameUi;
}

/**
 * L'interface de la partie, posée sur la scène 3D. Elle ne couvre rien :
 * seuls ses panneaux (`data-ui`) prennent le pointeur, le reste va à la carte.
 *
 * En haut, ce qu'on consulte : le score, qui joue, la case survolée. En bas,
 * ce avec quoi on joue : la météo, la stamina, les commandes et la main.
 */
export function GameScreen({ ui }: GameScreenProps) {
  const { devTools } = ui;
  return (
    <main className="absolute inset-0 grid grid-cols-[1fr_auto_1fr] grid-rows-[auto_minmax(0,1fr)_auto] gap-3 overflow-hidden p-3">
      {/*
        La colonne de gauche descend jusqu'au bas de l'écran : les panneaux de
        debug s'y partagent la place qui reste sous le score, et défilent
        au-delà.
      */}
      <div className="col-start-1 row-span-2 row-start-1 flex min-h-0 w-56 flex-col gap-3 justify-self-start">
        <Scoreboard ui={ui.objectives} className="shrink-0" />
        {devTools && (
          <>
            <DevToolsPanel ui={devTools} />
            <DevBehaviorsPanel ui={devTools} />
          </>
        )}
      </div>
      <div className="col-start-2 row-start-1">
        <PlayerSelector ui={ui.player} />
      </div>
      {/* Les infos de case descendent sans pousser le reste de l'écran. */}
      <TileInfoPanel
        ui={ui.map}
        className="col-start-3 row-span-2 row-start-1 self-start justify-self-end"
      />

      <MatchBanner ui={ui.objectives} />

      <footer className="col-span-3 row-start-3 flex flex-col gap-3">
        <div className="relative flex items-end justify-between gap-3">
          <WeatherPanel ui={ui.weather} className="w-52" />
          {/* Le message se lit au-dessus de la main, là où le joueur regarde. */}
          <PlayNotice
            ui={ui.cards}
            className="absolute bottom-0 left-1/2 -translate-x-1/2"
          />
          <div className="flex flex-col items-stretch gap-2">
            <StaminaGauge ui={ui.player} />
            <HandControls ui={ui.cards} />
          </div>
        </div>
        <CardHand
          ui={ui.cards}
          onRemoveBehavior={
            devTools
              ? (cardId) => devTools.events.emit("behavior:remove", { cardId })
              : undefined
          }
        />
      </footer>

      {/* Au-dessus de tout : la modale recouvre l'écran tant qu'elle est ouverte. */}
      <CardCreatorDialog ui={ui.cards} />
    </main>
  );
}
