import type {
  BrushBudget,
  CardCreatorViewData,
} from "@/client/code/Cards/Utilities/presentCardCreator";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { useViewStore } from "@/game-v2/code/Core/hooks/use-view-store";
import { Button } from "@/game-v2/code/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/game-v2/code/ui/dialog";
import { Label } from "@/game-v2/code/ui/label";
import { cn } from "@/game-v2/code/ui/lib/utils";
import { Switch } from "@/game-v2/code/ui/switch";
import type { CardsUi } from "../Types/CardsUi.type";
import { CreatorBrush } from "./creator-brush";
import { CreatorGrid } from "./creator-grid";

/** Où en est le budget face à la prochaine cellule : la couleur de son prix. */
const BRUSH_BUDGET_CLASS: Readonly<Record<BrushBudget, string>> = {
  within: "bg-success/15 text-success",
  tight: "bg-warning/15 text-warning",
  over: "bg-destructive/15 text-destructive",
};

const SAVE_SWITCH_ID = "card-creator-save";

interface CardCreatorDialogProps {
  readonly ui: CardsUi;
}

/**
 * La modale du créateur de carte : le joueur y dessine une carte, cellule
 * par cellule, dans la limite d'un coût. Elle ne tient aucun état : chaque
 * geste part en intention, et le créateur (`CardCreator`) republie.
 */
export function CardCreatorDialog({ ui }: CardCreatorDialogProps) {
  const data = useViewStore(ui.creator);
  const { events } = ui;
  return (
    <Dialog
      open={data !== null}
      onOpenChange={(open) => {
        if (!open) events.emit("card-creator:close", undefined);
      }}
    >
      {data && (
        <DialogContent
          showCloseButton={false}
          className="gap-5 p-5 sm:max-w-3xl"
        >
          <CreatorContent data={data} ui={ui} />
        </DialogContent>
      )}
    </Dialog>
  );
}

interface CreatorContentProps {
  readonly data: CardCreatorViewData;
  readonly ui: CardsUi;
}

function CreatorContent({ data, ui }: CreatorContentProps) {
  const t = useTranslate();
  const { events } = ui;
  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-lg">{t(data.title)}</DialogTitle>
        {/* La ligne garde sa place : la modale ne saute pas d'un mode à l'autre. */}
        <DialogDescription className="min-h-5">
          {data.note ? t(data.note) : null}
        </DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-6">
        <CreatorBrush data={data} events={events} />

        <div className="flex flex-col gap-3">
          <CreatorGrid
            data={data}
            onToggleCell={(x, y) => events.emit("card-creator:cell", { x, y })}
            className="w-full"
          />
          <p className="flex items-center justify-center gap-2 text-sm">
            <span
              className={cn(
                "font-semibold tabular-nums",
                data.cost > data.maximumCost && "text-destructive",
              )}
            >
              {t("cards:creator.cost", {
                cost: data.cost,
                maximum: data.maximumCost,
              })}
            </span>
            <span
              aria-label={t("cards:creator.brushCost", {
                cost: data.brushCost,
              })}
              className={cn(
                "rounded-md px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums",
                BRUSH_BUDGET_CLASS[data.brushBudget],
              )}
            >
              +{data.brushCost}
            </span>
          </p>
          {/* La ligne d'aide garde sa hauteur : la modale ne saute pas à la fin. */}
          <p role="status" className="min-h-4 text-center text-xs text-warning">
            {data.hint ? t(data.hint) : null}
          </p>
        </div>
      </div>

      <DialogFooter className="items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <Switch
            id={SAVE_SWITCH_ID}
            checked={data.saved}
            onCheckedChange={() => events.emit("card-creator:save", undefined)}
          />
          <Label
            htmlFor={SAVE_SWITCH_ID}
            className="flex-col items-start gap-0"
          >
            {t("cards:creator.save.label")}
            <span className="text-xs font-normal text-muted-foreground">
              {t(
                data.saved
                  ? "cards:creator.save.kept"
                  : "cards:creator.save.gameOnly",
              )}
            </span>
          </Label>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => events.emit("card-creator:close", undefined)}
          >
            {t("cards:creator.cancel")}
          </Button>
          <Button
            disabled={!data.canCreate}
            onClick={() => events.emit("card-creator:validate", undefined)}
          >
            {t(data.validateLabel)}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}
