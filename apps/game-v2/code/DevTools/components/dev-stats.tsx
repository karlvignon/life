import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import type { DevToolsUi } from "../Types/DevToolsUi.type";

interface DevStatsProps {
  readonly ui: DevToolsUi;
}

/** Les mesures de la frame : seule partie du panneau qui change en continu. */
export function DevStats({ ui }: DevStatsProps) {
  const t = useTranslate();
  const { fps, averageRenderTimeMs } = useViewStore(ui.stats);
  return (
    <p className="flex justify-between gap-2 font-mono text-[0.7rem] text-muted-foreground tabular-nums">
      <span>{t("devTools:stats.fps", { fps })}</span>
      <span>
        {t("devTools:stats.renderCpu", {
          milliseconds: averageRenderTimeMs.toFixed(2),
        })}
      </span>
    </p>
  );
}
