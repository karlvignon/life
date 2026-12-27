import { Thermometer, Wind } from "lucide-react";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import { cn } from "@/game-v2/code/ui/lib/utils";
import type { WeatherUi } from "../Types/WeatherUi.type";

interface WeatherPanelProps {
  readonly ui: WeatherUi;
  readonly className?: string;
}

/** La météo du cycle courant : le vent et la température. */
export function WeatherPanel({ ui, className }: WeatherPanelProps) {
  const t = useTranslate();
  const weather = useViewStore(ui.weather);
  return (
    <section
      data-ui
      aria-label={t("weather:title")}
      className={cn("panel flex flex-col gap-1.5 px-3 py-2.5", className)}
    >
      <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        {t("weather:title")}
      </h2>
      <p className="flex items-center gap-2 text-sm tabular-nums">
        <Wind className="size-4 text-info" aria-hidden />
        {t("weather:wind", { strength: weather.windStrength.toFixed(1) })}
      </p>
      <p className="flex items-center gap-2 text-sm tabular-nums">
        <Thermometer className="size-4 text-warning" aria-hidden />
        {t("weather:temperature", { degrees: weather.degrees.toFixed(1) })}
      </p>
    </section>
  );
}
