import { Zap } from "lucide-react";
import type { CSSProperties } from "react";
import type { CardViewData } from "@/client/code/Cards/Utilities/presentCard";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { toCssColor } from "@/game-v2/code/Core/utils/css-color";
import { BehaviorIcon } from "@/game-v2/code/Plants/view";
import { cn } from "@/game-v2/code/ui/lib/utils";
import { formatStat } from "../utils/format-stat";
import { BirthPattern } from "./birth-pattern";
import { CardPattern } from "./card-pattern";

/** Largeur du cadre du motif divisée par sa hauteur. */
const PATTERN_ASPECT_RATIO = 2.1;

interface GameCardProps {
  readonly card: CardViewData;
  /** La carte est celle que le joueur s'apprête à poser. */
  readonly selected?: boolean;
  readonly className?: string;
}

/**
 * Le recto d'une carte : coût, nom, motif, famille, texte de règle et
 * statistiques de son essence. Purement visuelle : qui la pose décide de ce
 * qu'un clic en fait.
 */
export function GameCard({ card, selected = false, className }: GameCardProps) {
  const t = useTranslate();
  const { pattern, stats, graft, birthPattern } = card;
  return (
    <article
      style={{ "--essence": toCssColor(card.essence.color) } as CSSProperties}
      className={cn(
        "flex h-60 w-42 flex-col gap-1.5 rounded-xl border border-border p-2 text-left shadow-xl shadow-black/50 transition-[border-color,box-shadow]",
        // Une carte behavior ne pose rien : du papier doré, pas la nuit des
        // cartes de plantes.
        graft
          ? "paper paper-gold border-gold text-foreground"
          : "bg-[oklch(0.2_0.028_208)] bg-[linear-gradient(160deg,color-mix(in_oklch,var(--essence)_16%,transparent),transparent_45%)]",
        selected &&
          "border-primary shadow-[0_0_0_1px_var(--primary),0_0_28px_-4px_var(--primary)]",
        className,
      )}
    >
      <header className="flex items-center gap-2">
        <span
          className="flex h-6 shrink-0 items-center gap-0.5 rounded-md bg-warning/15 px-1.5 text-xs font-semibold text-warning tabular-nums"
          aria-label={t("cards:card.cost", { cost: card.staminaCost })}
        >
          <Zap className="size-3" aria-hidden />
          {card.staminaCost}
        </span>
        <h3 className="min-w-0 flex-1 truncate text-[0.8125rem] leading-tight font-semibold">
          {t(card.label)}
        </h3>
      </header>

      <div className="rounded-lg border border-border bg-background/60 p-1">
        {graft ? (
          <div
            className="flex items-center justify-center"
            style={{ aspectRatio: PATTERN_ASPECT_RATIO }}
          >
            <BehaviorIcon display={graft.power.display} className="size-12" />
          </div>
        ) : (
          <CardPattern
            pattern={pattern}
            aspectRatio={PATTERN_ASPECT_RATIO}
            className="w-full"
          />
        )}
      </div>

      <p className="flex items-center gap-1.5 text-[0.625rem] font-semibold tracking-wider text-muted-foreground uppercase">
        {/* Une carte behavior accepte parfois plusieurs familles : aucune
            couleur ne les dit toutes. */}
        {!graft && (
          <span className="size-2 shrink-0 rounded-full bg-(--essence) shadow-[0_0_8px_var(--essence)]" />
        )}
        <span className="truncate">
          {(graft?.familyLabels ?? [card.familyLabel])
            .map((label) => t(label))
            .join(" · ")}
        </span>
        {birthPattern && (
          // Plus haut que le texte, sans grandir la ligne.
          <BirthPattern
            pattern={birthPattern}
            gridKind={pattern.gridKind}
            className="-my-1 ml-auto size-5"
          />
        )}
        {card.capacity > 1 && (
          <span
            aria-label={t("cards:card.capacity", { capacity: card.capacity })}
            className="shrink-0 rounded bg-warning px-1 py-0.5 text-[0.5625rem] leading-none font-bold tracking-normal text-background"
          >
            ×{card.capacity}
          </span>
        )}
        {card.consumable && (
          <span className="ml-auto shrink-0 rounded bg-warning/15 px-1 py-0.5 text-[0.5rem] leading-none tracking-normal text-warning">
            {t("cards:card.consumable")}
          </span>
        )}
      </p>

      <div className="flex min-h-0 flex-1 flex-col justify-center gap-1 overflow-hidden rounded-lg bg-foreground/6 px-2 py-1.5 text-center">
        {/* La légende dit en icônes ce que le texte d'une carte créée dit en
            lettres ; celui d'une carte behavior explique son pouvoir. */}
        {card.powerLegend.length > 0 && !graft ? (
          <ul className="flex flex-col gap-1 self-center text-[0.6875rem] leading-none font-medium text-foreground/90">
            {card.powerLegend.map(({ id, label, display }) => (
              <li key={id} className="flex items-center gap-1.5">
                <BehaviorIcon display={display} className="size-4" />
                {t(label)}
              </li>
            ))}
          </ul>
        ) : (
          // Trois lignes tiennent ; un texte plus long se lit en entier au survol.
          <p
            title={card.rulesText ? t(card.rulesText) : undefined}
            className="line-clamp-3 text-[0.625rem] leading-snug text-foreground/90"
          >
            {card.rulesText ? t(card.rulesText) : "—"}
          </p>
        )}
        {card.flavorText && (
          <p className="line-clamp-2 text-[0.5625rem] leading-snug text-muted-foreground italic">
            {t(card.flavorText)}
          </p>
        )}
      </div>

      <footer className="flex min-h-6 flex-col justify-center px-6 text-center font-mono text-[0.5625rem] leading-tight">
        {graft ? (
          <p className="text-muted-foreground">
            {graft.range > 0
              ? t("cards:card.graftArea", { range: graft.range })
              : t("cards:card.graft")}
          </p>
        ) : (
          <>
            <p className="truncate text-muted-foreground">
              {t("cards:card.pattern", {
                width: pattern.bounds.width,
                height: pattern.bounds.height,
                count: pattern.cellCount,
              })}
            </p>
            <p className="truncate font-semibold">
              {t("cards:card.stats", {
                life: formatStat(stats.life),
                maximumLife: formatStat(stats.maximumLife),
                reproducibility: formatStat(stats.reproducibility),
              })}
            </p>
          </>
        )}
      </footer>
    </article>
  );
}
