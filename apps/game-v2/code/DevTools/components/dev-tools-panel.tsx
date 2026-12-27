import { ChevronDown, LogOut, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import { Button } from "@/game-v2/code/ui/button";
import { cn } from "@/game-v2/code/ui/lib/utils";
import type { DevToolsUi } from "../Types/DevToolsUi.type";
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
    <section
      data-ui
      aria-label={t("devTools:title")}
      className={cn("panel flex flex-col", className)}
    >
      <button
        type="button"
        aria-expanded={view.open}
        onClick={() => events.emit("panel:toggle", { open: !view.open })}
        className="flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Wrench className="size-3.5 text-primary" aria-hidden />
        {t("devTools:title")}
        <ChevronDown
          className={cn(
            "ml-auto size-4 transition-transform duration-200",
            !view.open && "-rotate-90",
          )}
          aria-hidden
        />
      </button>
      <div className="shrink-0 px-3 pb-2">
        <DevStats ui={ui} />
      </div>
      {/* Le corps se replie en glissant : sa rangée passe de sa hauteur à rien. */}
      <div
        inert={!view.open}
        className={cn(
          "grid min-h-0 transition-[grid-template-rows] duration-200 ease-out",
          view.open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        {/* Trop haut pour la place qui reste : le corps défile. */}
        <div className="flex min-h-0 flex-col overflow-hidden">
          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto border-t border-border px-3 py-2.5">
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
                onChange={(normalized) =>
                  events.emit("speed:change", { normalized })
                }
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
                onChange={(enabled) =>
                  events.emit("team-colors:toggle", { enabled })
                }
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
          </div>
        </div>
      </div>
    </section>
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
