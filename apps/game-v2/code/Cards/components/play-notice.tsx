import { CircleCheck, TriangleAlert } from "lucide-react";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import { cn } from "@/game-v2/code/ui/lib/utils";
import type { CardsUi } from "../Types/CardsUi.type";

interface PlayNoticeProps {
  readonly ui: CardsUi;
  readonly className?: string;
}

/**
 * Ce qu'il est advenu de la dernière carte : pourquoi elle n'a pas été
 * jouée, ou qu'elle est sauvegardée. Absent quand il n'y a rien à dire.
 */
export function PlayNotice({ ui, className }: PlayNoticeProps) {
  const t = useTranslate();
  const notice = useViewStore(ui.notice);
  if (notice === null) return null;
  const Icon = notice.success ? CircleCheck : TriangleAlert;
  return (
    <p
      role="status"
      className={cn(
        "panel flex animate-in items-center gap-2 px-3.5 py-2 text-sm font-medium duration-200 fade-in-0 slide-in-from-bottom-2",
        notice.success
          ? "border-success/40 text-success"
          : "border-warning/40 text-warning",
        className,
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {t(notice.text)}
    </p>
  );
}
