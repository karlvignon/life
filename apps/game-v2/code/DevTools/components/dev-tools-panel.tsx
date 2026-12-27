import { LogOut, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import { Button } from "@/game-v2/code/ui/button";
import type { DevToolsUi } from "../Types/DevToolsUi.type";
import { DevPanel } from "./dev-panel";
import { DevSlider } from "./dev-slider";
import { DevStats } from "./dev-stats";
import { DevToggle } from "./dev-toggle";

interface DevToolsPanelProps {
  readonly ui: DevToolsUi;
  readonly className?: string;
}

/**
 * Le panneau de debug : mesures de frame, météo forcée, réglages de la
 * partie et sortie. Son en-tête le replie. Il ne garde aucun réglage : il
 * montre ceux de la partie et émet ce que le joueur demande.
 */
export function DevToolsPanel({ ui, className }: DevToolsPanelProps) {
  const t = useTranslate();
  const view = useViewStore(ui.settings);
  const { events } = ui;
  return (
    <DevPanel
      title={t("devTools:title")}
      icon={Wrench}
      open={view.open}
      onToggle={(open) => events.emit("panel:toggle", { open })}
      summary={<DevStats ui={ui} />}
      className={className}
    >
      <Section title={t("devTools:weather.title")}>
        <DevToggle
          label={t("devTools:weather.enabled")}
          checked={view.weatherOverrideEnabled}
          onChange={(enabled) =>
            events.emit("weather-override:toggle", { enabled })
          }
        />
        <DevSlider
          label={t("devTools:weather.wind")}
          valueText={view.windStrength.value.toFixed(1)}
          normalized={view.windStrength.normalized}
          onChange={(windStrength) =>
            events.emit("weather-override:wind-change", { windStrength })
          }
        />
        <DevSlider
          label={t("devTools:weather.temperature")}
          valueText={t("devTools:weather.degrees", {
            degrees: view.degrees.value.toFixed(1),
          })}
          normalized={view.degrees.normalized}
          onChange={(degrees) =>
            events.emit("weather-override:degrees-change", { degrees })
          }
        />
      </Section>
      <Section title={t("devTools:gameplay.title")}>
        <DevSlider
          label={t("devTools:gameplay.speed")}
          valueText={
            view.speed.value <= 0
              ? t("devTools:gameplay.paused")
              : t("devTools:gameplay.stepsPerSecond", {
                  speed: view.speed.value.toFixed(1),
                })
          }
          normalized={view.speed.normalized}
          onChange={(normalized) => events.emit("speed:change", { normalized })}
        />
        <DevToggle
          label={t("devTools:gameplay.freeCards")}
          checked={view.cardStaminaCostsDisabled}
          onChange={(disabled) =>
            events.emit("card-stamina-cost:toggle", { disabled })
          }
        />
        <DevToggle
          label={t("devTools:gameplay.reproductibilityScores")}
          checked={view.reproductibilityMapEnabled}
          onChange={(enabled) =>
            events.emit("reproductibility-map:toggle", { enabled })
          }
        />
        <DevToggle
          label={t("devTools:gameplay.teamColors")}
          checked={view.teamColorsEnabled}
          onChange={(enabled) => events.emit("team-colors:toggle", { enabled })}
        />
      </Section>
      <Button
        variant="destructive"
        size="sm"
        onClick={() => events.emit("game:leave", {})}
      >
        <LogOut aria-hidden />
        {t("devTools:leaveGame")}
      </Button>
    </DevPanel>
  );
}

function Section({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-[0.65rem] font-semibold tracking-wider text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </div>
  );
}
