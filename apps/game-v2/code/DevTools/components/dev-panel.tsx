import { ChevronDown, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/game-v2/code/ui/lib/utils";

interface DevPanelProps {
  readonly title: string;
  readonly icon: LucideIcon;
  readonly open: boolean;
  readonly onToggle: (open: boolean) => void;
  /** Ce qui reste visible sous l'en-tête, même replié. */
  readonly summary?: ReactNode;
  /** Ce qui reste en tête du corps quand il défile. */
  readonly toolbar?: ReactNode;
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * Un panneau de debug : son en-tête replie son corps, qui défile s'il est
 * trop haut. Il ne sait pas s'il est ouvert : on le lui dit.
 */
export function DevPanel({
  title,
  icon: Icon,
  open,
  onToggle,
  summary,
  toolbar,
  className,
  children,
}: DevPanelProps) {
  return (
    <section
      data-ui
      aria-label={title}
      // Serré, le panneau rétrécit jusqu'à ce qui se voit replié, pas en deçà :
      // il déborderait sur son voisin.
      className={cn(
        "panel flex flex-col",
        summary ? "min-h-14.5" : "min-h-8.5",
        className,
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onToggle(!open)}
        className="flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Icon className="size-3.5 text-primary" aria-hidden />
        {title}
        <ChevronDown
          className={cn(
            "ml-auto size-4 transition-transform duration-200",
            !open && "-rotate-90",
          )}
          aria-hidden
        />
      </button>
      {summary && <div className="shrink-0 px-3 pb-2">{summary}</div>}
      {/* Le corps se replie en glissant : sa rangée passe de sa hauteur à rien. */}
      <div
        inert={!open}
        className={cn(
          "grid min-h-0 transition-[grid-template-rows] duration-200 ease-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        {/* Trop haut pour la place qui reste : le corps défile. */}
        <div className="flex min-h-0 flex-col overflow-hidden">
          {toolbar && (
            <div className="shrink-0 border-t border-border px-3 py-2">
              {toolbar}
            </div>
          )}
          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto border-t border-border px-3 py-2.5">
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}
