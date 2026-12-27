import type {
  TileInfoCellView,
  TileInfoModifierView,
} from "@/client/code/Map/Types/TileInfo.type";
import {
  modifierParts,
  ownershipLines,
} from "@/client/code/Map/Utilities/TileInfoLines";
import { Gauge } from "@/game-v2/code/Core/components/gauge";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import { toCssColor } from "@/game-v2/code/Core/utils/css-color";
import { cn } from "@/game-v2/code/ui/lib/utils";
import type { MapUi } from "../Types/MapUi.type";

interface TileInfoPanelProps {
  readonly ui: MapUi;
  readonly className?: string;
}

/**
 * Ce que porte la case survolée : sa cellule (essence, vie, qui la tient), ou
 * comment se ramasse le pickup qui s'y trouve, et
 * les modificateurs qui agissent sur elle. Absent quand le pointeur n'est
 * sur aucune case. Il se lit sans se toucher : la carte reste visée dessous.
 */
export function TileInfoPanel({ ui, className }: TileInfoPanelProps) {
  const t = useTranslate();
  const view = useViewStore(ui.tileInfo);
  if (view === null) return null;
  const { cell, pickup, modifiers } = view;
  return (
    // Sans `data-ui` : le panneau ne prend pas le pointeur. S'il le prenait,
    // le survoler ôterait le survol de la case, donc le panneau lui-même.
    <section className={cn("panel flex w-64 flex-col gap-3 p-3.5", className)}>
      <header className="flex items-center gap-2.5">
        <span
          className={cn(
            "size-3 shrink-0 rounded-full",
            cell === null && "bg-muted-foreground/50",
          )}
          style={
            cell
              ? {
                  backgroundColor: toCssColor(cell.essenceColor),
                  boxShadow: `0 0 12px ${toCssColor(cell.essenceColor)}`,
                }
              : undefined
          }
        />
        <div className="min-w-0 leading-tight">
          <h2 className="truncate text-base font-semibold">
            {t(cell?.essenceName ?? "map:tileInfo.emptyCell")}
          </h2>
          <p className="font-mono text-[0.6875rem] tracking-wide text-muted-foreground">
            {t("map:tileInfo.coordinates", { x: view.x, y: view.y })}
          </p>
        </div>
      </header>
      {pickup && (
        <p className="font-mono text-[0.6875rem] text-muted-foreground">
          {t(`map:tileInfo.pickup.${pickup}`)}
        </p>
      )}
      {cell && <TileCell cell={cell} />}
      {modifiers.length > 0 && <TileModifiers modifiers={modifiers} />}
    </section>
  );
}

function TileCell({ cell }: { readonly cell: Readonly<TileInfoCellView> }) {
  const t = useTranslate();
  const lifeLabel = t("map:tileInfo.life");
  return (
    <>
      <ul className="font-mono text-[0.6875rem] text-muted-foreground">
        {ownershipLines(cell).map((line, index) => (
          <li key={index}>{t(line)}</li>
        ))}
      </ul>
      <div className="flex flex-col gap-1.5">
        <p className="flex items-baseline justify-between">
          <span className="text-[0.625rem] font-semibold tracking-widest text-muted-foreground">
            {lifeLabel}
          </span>
          <span className="font-mono text-xs font-semibold tabular-nums">
            {cell.life} / {cell.maximumLife}
          </span>
        </p>
        <Gauge
          value={cell.life}
          maximum={cell.maximumLife}
          color={toCssColor(cell.essenceColor)}
          label={lifeLabel}
        />
      </div>
    </>
  );
}

function TileModifiers({
  modifiers,
}: {
  readonly modifiers: ReadonlyArray<Readonly<TileInfoModifierView>>;
}) {
  const t = useTranslate();
  return (
    <div className="flex flex-col gap-1.5 border-t border-border pt-2.5">
      <h3 className="text-[0.625rem] font-semibold tracking-widest text-muted-foreground">
        {t("map:tileInfo.modifiers", { total: modifiers.length })}
      </h3>
      <ul className="flex flex-col gap-1 font-mono text-[0.625rem] leading-snug">
        {modifiers.map((modifier, index) => (
          <li key={index}>
            {modifierParts(modifier)
              .map((part) => t(part))
              .join(" · ")}
          </li>
        ))}
      </ul>
    </div>
  );
}
