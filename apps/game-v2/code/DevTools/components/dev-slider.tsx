import { useId } from "react";
import { Slider } from "@/game-v2/code/ui/slider";

/** Pas du curseur, sur sa course de 0 à 1. */
const STEP = 0.005;

interface DevSliderProps {
  readonly label: string;
  /** La valeur du réglage, telle qu'on la lit. */
  readonly valueText: string;
  /** Position du curseur, entre 0 et 1. */
  readonly normalized: number;
  readonly disabled?: boolean;
  /** Le curseur a été déplacé à cette position, entre 0 et 1. */
  readonly onChange: (normalized: number) => void;
}

/**
 * Un réglage continu du panneau de debug. Le curseur ne garde rien : sa
 * position est celle du réglage dans la partie, et le déplacer est une
 * demande.
 */
export function DevSlider({
  label,
  valueText,
  normalized,
  disabled,
  onChange,
}: DevSliderProps) {
  const labelId = useId();
  return (
    <div className="flex flex-col gap-1">
      <p className="flex items-baseline justify-between gap-2 text-xs">
        <span id={labelId}>{label}</span>
        <span className="font-mono text-muted-foreground tabular-nums">
          {valueText}
        </span>
      </p>
      <Slider
        aria-labelledby={labelId}
        min={0}
        max={1}
        step={STEP}
        value={normalized}
        disabled={disabled}
        // Un seul curseur : la valeur est un nombre, jamais une plage.
        onValueChange={(value) => {
          if (typeof value === "number") onChange(value);
        }}
      />
    </div>
  );
}
