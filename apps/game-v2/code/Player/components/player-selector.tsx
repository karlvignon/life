import type { CSSProperties } from "react";
import type { PlayerSelectionOption } from "@/client/code/Player/Types/PlayerUi.type";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import { toCssColor } from "@/game-v2/code/Core/utils/css-color";
import { cn } from "@/game-v2/code/ui/lib/utils";
import type { PlayerUi } from "../Types/PlayerUi.type";

interface PlayerSelectorProps {
  readonly ui: PlayerUi;
}

/**
 * Qui pose les cartes. Un client qui incarne plusieurs joueurs choisit
 * lequel tient la souris ; les autres y lisent seulement qui ils sont.
 */
export function PlayerSelector({ ui }: PlayerSelectorProps) {
  const t = useTranslate();
  const selectedPlayerId = useViewStore(ui.selectedPlayerId);
  if (ui.options.length === 0) return null;
  return (
    <div
      data-ui
      role="group"
      aria-label={t("player:selector.title")}
      className="panel flex items-center gap-1 p-1"
    >
      {ui.options.map((option) => (
        <PlayerOption
          key={option.id}
          option={option}
          selected={option.id === selectedPlayerId}
          selectable={ui.options.length > 1}
          onSelect={() =>
            ui.events.emit("player:select", { playerId: option.id })
          }
        />
      ))}
    </div>
  );
}

interface PlayerOptionProps {
  readonly option: PlayerSelectionOption;
  readonly selected: boolean;
  /** Faux quand il n'y a qu'un joueur : rien à choisir. */
  readonly selectable: boolean;
  readonly onSelect: () => void;
}

function PlayerOption({
  option,
  selected,
  selectable,
  onSelect,
}: PlayerOptionProps) {
  const t = useTranslate();
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={!selectable}
      onClick={onSelect}
      style={{ "--team": toCssColor(option.teamColor) } as CSSProperties}
      className={cn(
        "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring",
        selectable && "cursor-pointer hover:bg-muted",
        selected && "bg-(--team)/15",
        !selected && "opacity-60 hover:opacity-100",
      )}
    >
      <span className="size-2.5 shrink-0 rounded-full bg-(--team) shadow-[0_0_10px_var(--team)]" />
      <span className="leading-tight">
        <span className="block text-sm font-semibold">{t(option.label)}</span>
        <span className="block text-[0.6875rem] text-muted-foreground">
          {t(option.teamLabel)}
        </span>
      </span>
    </button>
  );
}
