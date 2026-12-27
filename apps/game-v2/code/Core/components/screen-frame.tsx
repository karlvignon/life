import { Sprout } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { cn } from "@/game-v2/code/ui/lib/utils";

/** Le nom du jeu : une marque, pas un texte à traduire. */
const BRAND = "Life";

interface ScreenFrameProps {
  readonly title: string;
  readonly subtitle?: string;
  /** Ce que l'écran propose en haut à droite : quitter, ouvrir le deck… */
  readonly actions?: ReactNode;
  /** Largeur du contenu : un formulaire est étroit, une liste est large. */
  readonly width?: "narrow" | "wide";
  readonly children?: ReactNode;
}

/**
 * Le cadre d'un écran hors partie : la nuit en fond, la marque, le titre.
 * Il est écrit une fois ; chaque écran le compose et n'apporte que son
 * contenu.
 */
export function ScreenFrame({
  title,
  subtitle,
  actions,
  width = "wide",
  children,
}: ScreenFrameProps) {
  const t = useTranslate();
  return (
    <div
      data-ui
      className="backdrop-night absolute inset-0 flex flex-col overflow-y-auto"
    >
      <header className="flex items-center justify-between gap-4 px-6 py-4">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary/15 text-primary ring-1 ring-primary/30">
            <Sprout className="size-5" aria-hidden />
          </span>
          <div className="leading-tight">
            <p className="text-lg font-semibold tracking-tight">{BRAND}</p>
            <p className="text-xs text-muted-foreground">
              {t("app:brand.tagline")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">{actions}</div>
      </header>
      <motion.main
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className={cn(
          "mx-auto flex w-full flex-1 flex-col gap-6 px-6 pt-6 pb-10",
          width === "narrow" ? "max-w-md justify-center" : "max-w-6xl",
        )}
      >
        <div className={cn(width === "narrow" && "text-center")}>
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          {subtitle !== undefined && (
            <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
          )}
        </div>
        {children}
      </motion.main>
    </div>
  );
}
