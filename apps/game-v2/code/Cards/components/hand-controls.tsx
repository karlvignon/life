import { Eraser, Plus } from "lucide-react";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { Button } from "@/game-v2/code/ui/button";
import { cn } from "@/game-v2/code/ui/lib/utils";
import type { CardsUi } from "../Types/CardsUi.type";

interface HandControlsProps {
  readonly ui: CardsUi;
  readonly className?: string;
}

/** Commandes de la main : créer une carte, vider la carte du jeu. */
export function HandControls({ ui, className }: HandControlsProps) {
  const t = useTranslate();
  const { events } = ui;
  return (
    <div
      data-ui
      className={cn("panel flex items-center gap-1.5 p-1.5", className)}
    >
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
