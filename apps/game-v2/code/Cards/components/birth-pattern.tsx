import { useMemo } from "react";
import type { CardViewData } from "@/client/code/Cards/Utilities/presentCard";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { cn } from "@/game-v2/code/ui/lib/utils";
import { layoutBirthPattern } from "../utils/birth-pattern-layout";

interface BirthPatternProps {
  readonly pattern: NonNullable<CardViewData["birthPattern"]>;
  readonly gridKind: CardViewData["pattern"]["gridKind"];
  readonly className?: string;
}

/**
 * Comment une plante naît, en tout petit : ses parents à la couleur de
 * l'essence (`--essence`), et en creux la case où elle apparaît.
 */
export function BirthPattern({
  pattern,
  gridKind,
  className,
}: BirthPatternProps) {
  const t = useTranslate();
  const { viewBox, parents, birth } = useMemo(
    () => layoutBirthPattern(pattern, gridKind),
    [pattern, gridKind],
  );
  return (
    <svg
      role="img"
      viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
      className={cn("block shrink-0", className)}
    >
      <title>{t("cards:card.birthPattern")}</title>
      {parents.map((points) => (
        <polygon key={points} points={points} className="fill-(--essence)" />
      ))}
      <polygon
        points={birth}
        strokeWidth={0.14}
        className="fill-foreground/15 stroke-foreground/60"
      />
    </svg>
  );
}
