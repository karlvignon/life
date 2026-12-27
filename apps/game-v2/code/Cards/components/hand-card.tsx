import { Lock, Pencil, Trash2 } from "lucide-react";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { cn } from "@/game-v2/code/ui/lib/utils";
import type { HandCardViewModel } from "../Types/CardsUi.type";
import { GameCard } from "./game-card";

interface HandCardProps {
  readonly card: HandCardViewModel;
  readonly selected: boolean;
  /** Dernière de la main : elle se montre entière, les autres se recouvrent. */
  readonly last: boolean;
  readonly onSelect: () => void;
  readonly onEdit: () => void;
  /** Retire la carte de la main ; absent pour une carte verrouillée. */
  readonly onDiscard?: () => void;
}

const MARK_CLASS =
  "absolute bottom-2 flex size-6 items-center justify-center rounded-md text-muted-foreground";

/**
 * Une carte en main. Sa place dans la main ne bouge pas : c'est la carte
 * qui se soulève au survol, pour que le pointeur ne la perde pas.
 */
export function HandCard({
  card,
  selected,
  last,
  onSelect,
  onEdit,
  onDiscard,
}: HandCardProps) {
  const t = useTranslate();
  const label = t(card.data.label);
  return (
    <li
      data-ui
      className={cn(
        "group relative h-60 min-w-7 basis-42 hover:z-20",
        last ? "shrink-0" : "shrink",
        selected && "z-10",
      )}
    >
      <div
        className={cn(
          "absolute top-0 left-0 origin-bottom transition-transform duration-150 ease-out group-hover:-translate-y-5 group-hover:scale-110",
          selected && "-translate-y-3",
          // Les marques posées sur la carte prennent son encre.
          card.data.graft && "paper",
        )}
      >
        <button
          type="button"
          aria-pressed={selected}
          aria-label={t("cards:card.select", { card: label })}
          onClick={onSelect}
          className="block cursor-pointer rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          <GameCard
            card={card.data}
            selected={selected}
            className="group-hover:border-(--essence)"
          />
        </button>
        {onDiscard ? (
          <button
            type="button"
            aria-label={t("cards:card.discard", { card: label })}
            onClick={onDiscard}
            className={cn(
              MARK_CLASS,
              "left-2 cursor-pointer transition-colors hover:bg-destructive/15 hover:text-destructive",
            )}
          >
            <Trash2 className="size-3.5" aria-hidden />
          </button>
        ) : (
          <span
            role="img"
            aria-label={t("cards:card.locked")}
            className={cn(MARK_CLASS, "left-2 opacity-60")}
          >
            <Lock className="size-3.5" aria-hidden />
          </span>
        )}
        {card.editable && (
          <button
            type="button"
            aria-label={t("cards:card.edit", { card: label })}
            onClick={onEdit}
            className={cn(
              MARK_CLASS,
              "right-2 cursor-pointer transition-colors hover:bg-primary/15 hover:text-primary",
            )}
          >
            <Pencil className="size-3.5" aria-hidden />
          </button>
        )}
      </div>
    </li>
  );
}
