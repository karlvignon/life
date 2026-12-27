import {
  Bomb,
  Copy,
  HeartPlus,
  Shield,
  Skull,
  Sparkle,
  Sprout,
  VolumeX,
  createLucideIcon,
  type LucideIcon,
} from "lucide-react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  BEHAVIOR_ICON_IDS,
  type BehaviorDisplay,
  type BehaviorIconId,
} from "@/shared/content/behaviorDisplay";
import { toCssColor } from "@/game-v2/code/Core/utils/css-color";
import { cn } from "@/game-v2/code/ui/lib/utils";

/**
 * Couronne d'épines, une vers chaque voisine : Lucide n'en a pas, elle est
 * tracée sur la même trame de 24.
 */
const Thorns = createLucideIcon("thorns", [
  [
    "path",
    {
      d: "M12 2L13.8 7.6L19.1 4.9L16.4 10.2L22 12L16.4 13.8L19.1 19.1L13.8 16.4L12 22L10.2 16.4L4.9 19.1L7.6 13.8L2 12L7.6 10.2L4.9 4.9L10.2 7.6Z",
      key: "thorns",
    },
  ],
]);

/**
 * Le dessin de chaque icône que le contenu peut demander : le seul endroit
 * qui relie un nom du jeu à une icône de Lucide.
 */
export const BEHAVIOR_ICONS = {
  skull: Skull,
  blast: Bomb,
  thorns: Thorns,
  twins: Copy,
  heal: HeartPlus,
  vigor: Sprout,
  shield: Shield,
  mute: VolumeX,
  spore: Sparkle,
} as const satisfies Record<BehaviorIconId, LucideIcon>;

/** Trait des icônes : plus épais que celui de l'interface, elles sont petites. */
const STROKE_WIDTH = 2.5;
/** Part du diamètre d'une pastille que son icône occupe. */
const ICON_SHARE = 0.68;

interface BehaviorIconProps {
  readonly display: BehaviorDisplay;
  readonly className?: string;
}

/** La pastille d'un comportement : son icône sur un disque de sa couleur. */
export function BehaviorIcon({ display, className }: BehaviorIconProps) {
  const Icon = BEHAVIOR_ICONS[display.icon];
  return (
    <span
      aria-hidden
      style={{ backgroundColor: toCssColor(display.color) }}
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full text-behavior-ink",
        className,
      )}
    >
      <Icon className="size-[68%]" strokeWidth={STROKE_WIDTH} />
    </span>
  );
}

interface BehaviorIconRowProps {
  readonly displays: ReadonlyArray<BehaviorDisplay>;
  /** Centre de la ligne, dans le repère du SVG qui la contient. */
  readonly x: number;
  readonly y: number;
  /** Diamètre d'une pastille, tant que la ligne tient dans `maximumWidth`. */
  readonly size: number;
  readonly maximumWidth: number;
}

/** Les mêmes pastilles, en ligne centrée, à l'intérieur d'un `<svg>`. */
export function BehaviorIconRow({
  displays,
  x,
  y,
  size,
  maximumWidth,
}: BehaviorIconRowProps) {
  const diameter = Math.min(size, maximumWidth / Math.max(1, displays.length));
  const iconSize = diameter * ICON_SHARE;
  return (
    <g aria-hidden className="pointer-events-none text-behavior-ink">
      {displays.map(({ icon, color }, rank) => {
        const Icon = BEHAVIOR_ICONS[icon];
        const centerX = x + (rank - (displays.length - 1) / 2) * diameter;
        return (
          <g key={`${rank}:${icon}`}>
            <circle
              cx={centerX}
              cy={y}
              r={diameter / 2}
              fill={toCssColor(color)}
              strokeWidth={diameter * 0.08}
              className="stroke-background"
            />
            <Icon
              x={centerX - iconSize / 2}
              y={y - iconSize / 2}
              width={iconSize}
              height={iconSize}
              strokeWidth={STROKE_WIDTH}
            />
          </g>
        );
      })}
    </g>
  );
}

/**
 * Écrit chaque icône en SVG, tracé blanc, à cette taille en pixels : la scène
 * en fait une texture sans rien connaître de React ni de Lucide.
 */
export function renderBehaviorIconMarkup(
  sizePx: number,
): Readonly<Record<BehaviorIconId, string>> {
  const host = document.createElement("div");
  const root = createRoot(host);
  const entries = BEHAVIOR_ICON_IDS.map((id) => {
    const Icon = BEHAVIOR_ICONS[id];
    flushSync(() =>
      root.render(
        <Icon size={sizePx} color="#ffffff" strokeWidth={STROKE_WIDTH} />,
      ),
    );
    return [id, host.innerHTML] as const;
  });
  root.unmount();
  return Object.fromEntries(entries) as Record<BehaviorIconId, string>;
}
