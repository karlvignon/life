import type { CSSProperties } from "react";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import { toCssColor } from "@/game-v2/code/Core/utils/css-color";
import type { ObjectivesUi } from "../Types/ObjectivesUi.type";

interface MatchBannerProps {
  readonly ui: ObjectivesUi;
}

/**
 * La fin de partie, dite au joueur actif : victoire ou défaite, à la couleur
 * de l'équipe gagnante. Elle ne prend pas le pointeur : la carte reste
 * visible et parcourable dessous.
 */
export function MatchBanner({ ui }: MatchBannerProps) {
  const t = useTranslate();
  const banner = useViewStore(ui.banner);
  if (banner === null) return null;
  return (
    <div
      role="status"
      style={{ "--team": toCssColor(banner.color) } as CSSProperties}
      className="absolute inset-x-0 top-1/3 flex animate-in flex-col items-center gap-2 border-y border-(--team)/40 bg-background/75 py-8 backdrop-blur-md duration-500 fade-in-0 zoom-in-95"
    >
      <p className="text-6xl font-bold tracking-tight text-(--team) drop-shadow-[0_0_28px_var(--team)]">
        {t(banner.title)}
      </p>
      <p className="text-lg text-muted-foreground">{t(banner.subtitle)}</p>
    </div>
  );
}
