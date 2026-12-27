import { Trophy } from "lucide-react";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import { toCssColor } from "@/game-v2/code/Core/utils/css-color";
import { cn } from "@/game-v2/code/ui/lib/utils";
import type { ObjectivesUi } from "../Types/ObjectivesUi.type";

interface ScoreboardProps {
  readonly ui: ObjectivesUi;
  readonly className?: string;
}

/** Les points de chaque équipe et ce qu'il faut tenir pour gagner. */
export function Scoreboard({ ui, className }: ScoreboardProps) {
  const t = useTranslate();
  const scoreboard = useViewStore(ui.scoreboard);
  // Une partie sans objectif n'a pas de score à montrer.
  if (scoreboard === null) return null;
  return (
    <section
      data-ui
      aria-label={t("objectives:scoreboard.title")}
      className={cn("panel flex flex-col gap-2 px-3 py-2.5", className)}
    >
      <h2 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        <Trophy className="size-3.5 text-warning" aria-hidden />
        {t("objectives:scoreboard.title")}
      </h2>
      <ul className="flex flex-col gap-1">
        {scoreboard.lines.map((line) => (
          <li key={line.teamId} className="flex items-center gap-2 text-sm">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: toCssColor(line.color) }}
            />
            <span className="flex-1 truncate">{t(line.label)}</span>
            <span className="font-mono font-semibold tabular-nums">
              {line.points}
              <span className="text-muted-foreground">
                {" "}
                / {scoreboard.goal}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-[0.6875rem] text-muted-foreground">
        {t("objectives:scoreboard.goal", { count: scoreboard.goal })}
      </p>
    </section>
  );
}
