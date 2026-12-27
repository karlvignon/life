import { useMemo } from "react";
import type { CardPatternViewData } from "@/client/code/Cards/Utilities/presentCard";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { toCssColor } from "@/game-v2/code/Core/utils/css-color";
import { BehaviorIconRow } from "@/game-v2/code/Plants/view";
import { cn } from "@/game-v2/code/ui/lib/utils";
import { layoutCardPattern } from "../utils/card-pattern-layout";

interface CardPatternProps {
  readonly pattern: CardPatternViewData;
  /** Largeur du cadre divisée par sa hauteur. */
  readonly aspectRatio: number;
  readonly className?: string;
}

/**
 * Le motif d'une carte : ses cellules, à la couleur de leur essence, sur des
 * cases de la forme de la grille où la carte se joue.
 */
export function CardPattern({
  pattern,
  aspectRatio,
  className,
}: CardPatternProps) {
  const t = useTranslate();
  const { viewBox, cells, annotations } = useMemo(
    () => layoutCardPattern(pattern, aspectRatio),
    [pattern, aspectRatio],
  );
  return (
    <svg
      aria-hidden
      viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
      className={cn("block", className)}
      style={{ aspectRatio }}
    >
      {cells.map(({ points, color }) =>
        color === null ? (
          <polygon key={points} points={points} className="fill-foreground/8" />
        ) : (
          <polygon
            key={points}
            points={points}
            fill={toCssColor(color)}
            className="stroke-white/30"
            strokeWidth={0.05}
          />
        ),
      )}
      {annotations.map(({ x, y, label, powers }) =>
        powers.length > 0 ? (
          <BehaviorIconRow
            key={`${x}:${y}`}
            displays={powers.map(({ display }) => display)}
            x={x}
            y={y}
            size={0.72}
            maximumWidth={0.92}
          />
        ) : (
          <text
            key={`${x}:${y}`}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={0.7}
            fontWeight={800}
            strokeWidth={0.14}
            className="fill-warning stroke-background [paint-order:stroke]"
          >
            {t(label)}
          </text>
        ),
      )}
    </svg>
  );
}
