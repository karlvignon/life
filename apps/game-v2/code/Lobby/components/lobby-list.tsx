import { ChevronLeft, ChevronRight } from "lucide-react";
import type { LobbyBrowserPresentation } from "@/client/code/Lobby/Utilities/LobbyBrowserPresentation";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { Badge } from "@/game-v2/code/ui/badge";
import { Button } from "@/game-v2/code/ui/button";
import { cn } from "@/game-v2/code/ui/lib/utils";

interface LobbyListProps {
  readonly browser: LobbyBrowserPresentation;
  readonly onSelect: (roomId: string) => void;
  readonly onChangePage: (page: number) => void;
}

/** Les lobbies ouverts, une page à la fois. */
export function LobbyList({ browser, onSelect, onChangePage }: LobbyListProps) {
  const t = useTranslate();
  const { rows, page, pageCount } = browser;
  return (
    <div className="grid gap-3">
      <ul className="grid gap-1.5">
        {rows.map((row) => (
          <li key={row.roomId}>
            <button
              type="button"
              aria-pressed={row.selected}
              onClick={() => onSelect(row.roomId)}
              className={cn(
                "flex h-12 w-full cursor-pointer items-center gap-3 rounded-lg border border-border bg-background/40 px-3 text-left text-sm transition-all hover:border-primary/60 hover:bg-primary/5",
                row.selected && "border-primary bg-primary/10",
                !row.joinable && !row.selected && "opacity-60",
              )}
            >
              <span className="font-medium">{t(row.name)}</span>
              <Badge variant={row.joinable ? "default" : "secondary"}>
                {t(row.state)}
              </Badge>
              <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                {t(row.seats)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {pageCount > 1 && (
        <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("lobby:browser.previousPage")}
            disabled={page === 0}
            onClick={() => onChangePage(page - 1)}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <span className="tabular-nums">
            {t("lobby:browser.page", { page: page + 1, pageCount })}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("lobby:browser.nextPage")}
            disabled={page >= pageCount - 1}
            onClick={() => onChangePage(page + 1)}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}
