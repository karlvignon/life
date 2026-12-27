import type { CSSProperties } from "react";
import { cn } from "@/game-v2/code/ui/lib/utils";
import { Progress } from "@/game-v2/code/ui/progress";

interface GaugeProps {
  readonly value: number;
  readonly maximum: number;
  /** Couleur de la part remplie, telle que le CSS l'écrit. */
  readonly color: string;
  /** Ce que la jauge mesure, pour qui ne la voit pas. */
  readonly label: string;
  readonly className?: string;
}

/** Une jauge horizontale : la part de `maximum` qu'atteint `value`. */
export function Gauge({ value, maximum, color, label, className }: GaugeProps) {
  return (
    <Progress
      aria-label={label}
      value={Math.max(0, Math.min(value, maximum))}
      max={maximum > 0 ? maximum : 1}
      style={{ "--gauge": color } as CSSProperties}
      className={cn(
        "**:data-[slot=progress-indicator]:bg-(--gauge) **:data-[slot=progress-indicator]:shadow-[0_0_10px_var(--gauge)] **:data-[slot=progress-track]:h-1.5",
        className,
      )}
    />
  );
}
