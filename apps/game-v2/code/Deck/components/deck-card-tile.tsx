import { Check, Trash2, Zap } from "lucide-react";
import type { CSSProperties } from "react";
import type { DeckCardLine } from "@/client/code/Deck/Utilities/DeckPresentation";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { toCssColor } from "@/game-v2/code/Core/utils/css-color";
import { cn } from "@/game-v2/code/ui/lib/utils";

interface DeckCardTileProps {
  readonly card: DeckCardLine;
  readonly onToggle: () => void;
  readonly onRemove: () => void;
}

/** Une carte de la collection : un clic la met dans le deck ou l'en sort. */
export function DeckCardTile({ card, onToggle, onRemove }: DeckCardTileProps) {
  const t = useTranslate();
  const label = t(card.label);
  return (
    <div
      className="relative"
      style={{ "--family": toCssColor(card.color) } as CSSProperties}
    >
      <button
        type="button"
        aria-pressed={card.inDeck}
        disabled={!card.selectable}
        onClick={onToggle}
        className={cn(
          "flex w-full flex-col gap-3 rounded-xl border border-border bg-background/40 p-3 text-left transition-all",
          card.selectable &&
            "cursor-pointer hover:-translate-y-0.5 hover:border-(--family)/70",
          card.inDeck &&
            "border-primary bg-primary/10 shadow-[0_0_24px_-8px_var(--primary)]",
          !card.selectable && !card.inDeck && "opacity-50",
        )}
      >
        <span className="flex items-center justify-between">
          <span className="size-8 rounded-lg bg-(--family) shadow-[0_0_18px_-4px_var(--family)]" />
          {card.inDeck && (
            <span
              className="flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground"
              aria-label={t("deck:card.inDeck")}
            >
              <Check className="size-3.5" aria-hidden />
            </span>
          )}
        </span>
        <span className="leading-tight">
          <span className="block truncate text-sm font-semibold">{label}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {t(card.family)}
          </span>
        </span>
        <span
          className="flex items-center gap-1 text-xs font-medium text-warning tabular-nums"
          aria-label={t("deck:card.cost", { cost: card.cost })}
        >
          <Zap className="size-3.5" aria-hidden />
          {card.cost}
        </span>
      </button>
      {card.removable && (
        <button
          type="button"
          aria-label={t("deck:card.remove", { card: label })}
          onClick={onRemove}
          className="absolute right-2 bottom-2 flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
