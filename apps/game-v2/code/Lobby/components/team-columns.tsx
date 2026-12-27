import { User } from "lucide-react";
import type { CSSProperties } from "react";
import type {
  SeatLine,
  TeamColumn,
} from "@/client/code/Lobby/Utilities/LobbyPresentation";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { toCssColor } from "@/game-v2/code/Core/utils/css-color";
import { cn } from "@/game-v2/code/ui/lib/utils";

interface TeamColumnsProps {
  readonly teams: ReadonlyArray<TeamColumn>;
  /** Le joueur demande cette place ; absent, aucune ne se choisit. */
  readonly onSelectSeat?: (seat: number) => void;
}

/** Les places d'un lobby, une colonne par équipe, à la couleur de l'équipe. */
export function TeamColumns({ teams, onSelectSeat }: TeamColumnsProps) {
  const t = useTranslate();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {teams.map((team, index) => (
        <div
          key={index}
          className="rounded-xl border border-border bg-background/40 p-3"
          style={{ "--team": toCssColor(team.color) } as CSSProperties}
        >
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <span className="size-2.5 rounded-full bg-(--team) shadow-[0_0_10px_var(--team)]" />
            {t(team.label)}
          </p>
          <ul className="grid gap-1.5">
            {team.seats.map((seat) => (
              <li key={seat.seat}>
                <Seat seat={seat} onSelect={onSelectSeat} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

interface SeatProps {
  readonly seat: SeatLine;
  readonly onSelect?: (seat: number) => void;
}

function Seat({ seat, onSelect }: SeatProps) {
  const t = useTranslate();
  const isFree = seat.status === "free";
  const isSelectable = seat.selectable && onSelect !== undefined;
  return (
    <button
      type="button"
      disabled={!isSelectable}
      onClick={() => onSelect?.(seat.seat)}
      className={cn(
        "flex h-10 w-full items-center gap-2 rounded-lg border px-3 text-left text-sm transition-all",
        isFree
          ? "border-dashed border-border text-muted-foreground"
          : "border-(--team)/40 bg-(--team)/10",
        seat.status === "you" && "ring-1 ring-(--team)",
        seat.status === "away" && "opacity-60",
        isSelectable &&
          "cursor-pointer hover:border-primary hover:bg-primary/10 hover:text-foreground",
      )}
    >
      <User className="size-4 shrink-0 opacity-60" aria-hidden />
      <span className="truncate font-medium">{t(seat.name)}</span>
      {seat.notes.length > 0 && (
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
          {seat.notes.map((note) => t(note)).join(" · ")}
        </span>
      )}
    </button>
  );
}
