import { Zap } from "lucide-react";
import { Gauge } from "@/game-v2/code/Core/components/gauge";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import { cn } from "@/game-v2/code/ui/lib/utils";
import type { PlayerUi } from "../Types/PlayerUi.type";

interface StaminaGaugeProps {
  readonly ui: PlayerUi;
  readonly className?: string;
}

/** La stamina du joueur actif : ce qu'il lui reste pour poser des cartes. */
export function StaminaGauge({ ui, className }: StaminaGaugeProps) {
  const t = useTranslate();
  const playerId = useViewStore(ui.selectedPlayerId);
  const { current, maximum } = useViewStore(ui.stamina);
  const title = t("player:stamina.title");
  return (
    <div
      data-ui
      className={cn("panel flex flex-col gap-2 px-3 py-2.5", className)}
    >
      <p className="flex items-center gap-1.5 text-xs">
        <Zap className="size-3.5 text-warning" aria-hidden />
        <span className="font-semibold tracking-wider text-muted-foreground uppercase">
          {title}
        </span>
        <span className="ml-auto font-mono text-sm font-semibold tabular-nums">
          {Math.floor(current)}
          <span className="text-muted-foreground"> / {maximum}</span>
        </span>
      </p>
      {/*
        Un autre joueur : sa jauge s'affiche telle quelle, sans glisser depuis
        celle du précédent.
      */}
      <Gauge
        key={playerId}
        value={current}
        maximum={maximum}
        color="var(--warning)"
        label={title}
      />
    </div>
  );
}
