import { Minus, Plus, Sparkles } from "lucide-react";
import { MAXIMUM_CARD_CAPACITY } from "@/shared/content/loots";
import type { BehaviorCardView } from "@/client/code/Cards/main";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import { toCssColor } from "@/game-v2/code/Core/utils/css-color";
import { BehaviorIcon } from "@/game-v2/code/Plants/view";
import { Button } from "@/game-v2/code/ui/button";
import type { DevToolsUi } from "../Types/DevToolsUi.type";
import { DevPanel } from "./dev-panel";

interface DevBehaviorsPanelProps {
  readonly ui: DevToolsUi;
  readonly className?: string;
}

/**
 * Tous les behaviors du jeu, chacun à mettre en main d'un clic, à la capacité
 * choisie en tête. Chaque clic donne une carte de plus, même pareille.
 */
export function DevBehaviorsPanel({ ui, className }: DevBehaviorsPanelProps) {
  const t = useTranslate();
  const { behaviorsOpen, behaviorCapacity, behaviors } = useViewStore(
    ui.settings,
  );
  return (
    <DevPanel
      title={t("devTools:behaviors.title")}
      icon={Sparkles}
      open={behaviorsOpen}
      onToggle={(open) => ui.events.emit("behaviors:toggle", { open })}
      toolbar={
        <CapacityStepper
          capacity={behaviorCapacity}
          onChange={(capacity) =>
            ui.events.emit("behaviors:capacity", { capacity })
          }
        />
      }
      className={className}
    >
      <ul className="flex flex-col gap-1.5">
        {behaviors.map((behavior) => (
          <BehaviorRow
            key={behavior.cardId}
            behavior={behavior}
            onGive={() =>
              ui.events.emit("behavior:give", { cardId: behavior.cardId })
            }
          />
        ))}
      </ul>
    </DevPanel>
  );
}

interface CapacityStepperProps {
  readonly capacity: number;
  readonly onChange: (capacity: number) => void;
}

/** La capacité de la prochaine carte donnée : de 1 à la plus grande du jeu. */
function CapacityStepper({ capacity, onChange }: CapacityStepperProps) {
  const t = useTranslate();
  return (
    <div className="flex items-center gap-1 text-xs">
      <span className="flex-1">{t("devTools:behaviors.capacity")}</span>
      <Button
        variant="secondary"
        size="icon-xs"
        disabled={capacity <= 1}
        aria-label={t("devTools:behaviors.decreaseCapacity")}
        onClick={() => onChange(capacity - 1)}
      >
        <Minus aria-hidden />
      </Button>
      <output className="w-6 text-center font-mono font-semibold tabular-nums">
        {capacity}
      </output>
      <Button
        variant="secondary"
        size="icon-xs"
        disabled={capacity >= MAXIMUM_CARD_CAPACITY}
        aria-label={t("devTools:behaviors.increaseCapacity")}
        onClick={() => onChange(capacity + 1)}
      >
        <Plus aria-hidden />
      </Button>
    </div>
  );
}

interface BehaviorRowProps {
  readonly behavior: BehaviorCardView;
  readonly onGive: () => void;
}

function BehaviorRow({ behavior, onGive }: BehaviorRowProps) {
  const t = useTranslate();
  const { power, familyLabels, rulesText } = behavior;
  const name = t(power.label);
  const color = toCssColor(power.display.color);
  return (
    <li
      title={t(rulesText)}
      // Un voile de la couleur du pouvoir, qui s'efface vers le bouton.
      style={{
        borderColor: `color-mix(in oklab, ${color} 35%, transparent)`,
        backgroundImage: `linear-gradient(90deg, color-mix(in oklab, ${color} 18%, transparent), transparent)`,
      }}
      className="flex items-center gap-2 rounded-lg border px-2 py-1.5"
    >
      <BehaviorIcon display={power.display} />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-xs font-semibold">{name}</span>
        <span className="block truncate text-[0.65rem] text-muted-foreground">
          {familyLabels.map((family) => t(family)).join(" · ")}
        </span>
      </span>
      <Button
        variant="secondary"
        size="icon-xs"
        aria-label={t("devTools:behaviors.give", { name })}
        onClick={onGive}
      >
        <Plus aria-hidden />
      </Button>
    </li>
  );
}
