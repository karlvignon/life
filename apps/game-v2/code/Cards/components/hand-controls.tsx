import { Eraser, Plus, RotateCw } from "lucide-react";
import { GAME_COMMANDS } from "@/client/code/Core/Types/Controls.type";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import { Button } from "@/game-v2/code/ui/button";
import { cn } from "@/game-v2/code/ui/lib/utils";
import type { CardsUi } from "../Types/CardsUi.type";

interface HandControlsProps {
  readonly ui: CardsUi;
  readonly className?: string;
}

/** Commandes de pose : tourner la carte, en créer une, vider la carte. */
export function HandControls({ ui, className }: HandControlsProps) {
  const t = useTranslate();
  const hand = useViewStore(ui.hand);
  const { events } = ui;
  return (
    <div
      data-ui
      className={cn("panel flex items-center gap-1.5 p-1.5", className)}
    >
      <Button
        variant="secondary"
        size="sm"
        // Sans carte sélectionnée, il n'y a rien à tourner.
        disabled={hand.selectedCardId === null}
        onClick={() =>
          events.emit(GAME_COMMANDS.rotatePlacementClockwise, undefined)
        }
        className="tabular-nums"
      >
        <RotateCw aria-hidden />
        {t("cards:hand.rotate", {
          degrees: hand.rotation,
          shortcut: hand.rotationShortcut,
        })}
      </Button>
      <Button
        size="sm"
        onClick={() => events.emit("card-creator:open", undefined)}
      >
        <Plus aria-hidden />
        {t("cards:hand.createCard")}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => ui.mapEvents.emit("map:clear", undefined)}
      >
        <Eraser aria-hidden />
        {t("cards:hand.clear")}
      </Button>
    </div>
  );
}
