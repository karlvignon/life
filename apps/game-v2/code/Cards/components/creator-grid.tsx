import { useMemo } from "react";
import type { CardCreatorViewData } from "@/client/code/Cards/Utilities/presentCardCreator";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { toCssColor } from "@/game-v2/code/Core/utils/css-color";
import { cn } from "@/game-v2/code/ui/lib/utils";
import { layoutCreatorGrid } from "../utils/creator-grid-layout";

interface CreatorGridProps {
  readonly data: Pick<CardCreatorViewData, "gridKind" | "gridSize" | "cells">;
  /** Le joueur pose ou retire une cellule sur cette case. */
  readonly onToggleCell: (x: number, y: number) => void;
  readonly className?: string;
}

/**
 * La grille où se dessine la carte : ses cases ont la forme de celles de la
 * partie. Un clic sur une case y pose le pinceau courant, ou la vide.
 */
export function CreatorGrid({
  data,
  onToggleCell,
  className,
}: CreatorGridProps) {
  const t = useTranslate();
  const { gridKind, gridSize, cells } = data;
  const { viewBox, tiles } = useMemo(
    () => layoutCreatorGrid(gridKind, gridSize, cells),
    [gridKind, gridSize, cells],
  );
  return (
    <svg
      role="group"
      aria-label={t("cards:creator.grid")}
      viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
      className={cn("block", className)}
    >
      {tiles.map(({ x, y, points, centerX, centerY, cell }) => (
        <g
          key={`${x}:${y}`}
          role="button"
          aria-pressed={cell !== null}
          aria-label={t("cards:creator.cell", { x, y })}
          onClick={() => onToggleCell(x, y)}
          className="group cursor-pointer"
        >
          <polygon
            points={points}
            fill={cell ? toCssColor(cell.color) : undefined}
            strokeWidth={0.04}
            className={cn(
              "transition-[fill,stroke]",
              cell
                ? "stroke-white/40 group-hover:stroke-white"
                : "fill-foreground/6 stroke-border group-hover:fill-foreground/15",
            )}
          />
          {/* Une essence assignée se distingue de celle de la famille. */}
          {cell?.assigned && (
            <circle
              cx={centerX}
              cy={centerY - 0.16}
              r={0.12}
              className="pointer-events-none fill-white/85"
            />
          )}
          {cell?.powerGlyphs && (
            <text
              x={centerX}
              y={centerY + 0.2}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={0.34}
              fontWeight={800}
              strokeWidth={0.09}
              className="pointer-events-none fill-warning stroke-background font-mono [paint-order:stroke]"
            >
              {cell.powerGlyphs}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
