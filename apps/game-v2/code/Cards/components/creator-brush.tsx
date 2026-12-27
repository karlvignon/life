import type { CSSProperties, ReactNode } from "react";
import type {
  CardCreatorEssenceOption,
  CardCreatorFamilyOption,
  CardCreatorPowerOption,
  CardCreatorViewData,
} from "@/client/code/Cards/Utilities/presentCardCreator";
import type { CardEvents } from "@/client/code/Cards/Types/CardUi.type";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { toCssColor } from "@/game-v2/code/Core/utils/css-color";
import { cn } from "@/game-v2/code/ui/lib/utils";
import { ScrollArea } from "@/game-v2/code/ui/scroll-area";

interface CreatorBrushProps {
  readonly data: CardCreatorViewData;
  readonly events: CardEvents;
}

/**
 * Le pinceau : la famille, l'essence et les pouvoirs que le prochain clic
 * pose sur une case de la grille.
 */
export function CreatorBrush({ data, events }: CreatorBrushProps) {
  const t = useTranslate();
  return (
    <div className="flex min-h-0 flex-col gap-4">
      <BrushSection heading={t("cards:creator.family.heading")}>
        <div className="flex flex-wrap gap-1.5">
          {data.families.map((family) => (
            <ColorOption
              key={family.id}
              option={family}
              onPick={() =>
                events.emit("card-creator:family", { familyId: family.id })
              }
            />
          ))}
        </div>
      </BrushSection>

      <BrushSection heading={t("cards:creator.essence.heading")}>
        {data.essences.length === 0 ? (
          <EmptyHint>{t("cards:creator.essence.none")}</EmptyHint>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {data.essences.map((essence) => (
              <ColorOption
                key={essence.id ?? "family"}
                option={essence}
                onPick={() =>
                  events.emit("card-creator:essence", { essenceId: essence.id })
                }
              />
            ))}
          </div>
        )}
      </BrushSection>

      <BrushSection
        heading={t("cards:creator.power.heading", { cost: data.powerCost })}
        className="min-h-0 flex-1"
      >
        {data.powers.length === 0 ? (
          <EmptyHint>
            {t(
              data.familySelected
                ? "cards:creator.power.none"
                : "cards:creator.power.noFamily",
            )}
          </EmptyHint>
        ) : (
          <ScrollArea className="h-52 pr-2.5">
            <ul className="flex flex-col gap-1.5">
              {data.powers.map((power) => (
                <li key={power.id}>
                  <PowerOption
                    power={power}
                    onToggle={() =>
                      events.emit("card-creator:power", { powerId: power.id })
                    }
                  />
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}
      </BrushSection>
    </div>
  );
}

interface BrushSectionProps {
  readonly heading: string;
  readonly className?: string;
  readonly children: ReactNode;
}

function BrushSection({ heading, className, children }: BrushSectionProps) {
  return (
    <section className={cn("flex flex-col gap-2", className)}>
      <h3 className="text-[0.6875rem] font-semibold tracking-wider text-muted-foreground uppercase">
        {heading}
      </h3>
      {children}
    </section>
  );
}

function EmptyHint({ children }: { readonly children: ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

interface ColorOptionProps {
  readonly option: CardCreatorFamilyOption | CardCreatorEssenceOption;
  readonly onPick: () => void;
}

/** Une famille ou une essence à choisir, à sa couleur. */
function ColorOption({ option, onPick }: ColorOptionProps) {
  const t = useTranslate();
  const label = t(option.label);
  // Une essence assignée se paie : son prix se lit avec son nom.
  const isPaid = "cost" in option && option.cost > 0;
  return (
    <button
      type="button"
      aria-pressed={option.active}
      onClick={onPick}
      style={{ "--option": toCssColor(option.color) } as CSSProperties}
      className={cn(
        "flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring",
        option.active &&
          "border-(--option) bg-(--option)/15 shadow-[0_0_14px_-4px_var(--option)]",
      )}
    >
      <span className="size-2.5 shrink-0 rounded-full bg-(--option)" />
      {isPaid
        ? t("cards:creator.essence.paid", { label, cost: option.cost })
        : label}
    </button>
  );
}

interface PowerOptionProps {
  readonly power: CardCreatorPowerOption;
  readonly onToggle: () => void;
}

/** Un pouvoir à donner aux prochaines cellules, avec son effet. */
function PowerOption({ power, onToggle }: PowerOptionProps) {
  const t = useTranslate();
  return (
    <button
      type="button"
      aria-pressed={power.active}
      onClick={onToggle}
      className={cn(
        "flex w-full cursor-pointer items-start gap-2.5 rounded-lg border border-border px-2.5 py-2 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring",
        power.active && "border-warning/60 bg-warning/10",
      )}
    >
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-md bg-muted font-mono text-xs font-bold text-muted-foreground",
          power.active && "bg-warning text-warning-foreground",
        )}
        aria-hidden
      >
        {power.glyph}
      </span>
      <span className="min-w-0 leading-snug">
        <span className="block text-xs font-semibold">{t(power.label)}</span>
        <span className="block text-[0.6875rem] text-muted-foreground">
          {t(power.rulesText)}
        </span>
      </span>
    </button>
  );
}
