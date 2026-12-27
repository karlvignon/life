import { Minus, Plus } from "lucide-react";
import type { LobbyConfig } from "@/shared/content/lobbyConfig";
import {
  lobbyFormRows,
  lobbyFormTabs,
  lobbyPresetSummary,
  selectLobbyPreset,
  stepLobbyConfig,
} from "@/client/code/Lobby/Utilities/LobbyForm";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { Button } from "@/game-v2/code/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/game-v2/code/ui/tabs";

interface LobbyFormProps {
  readonly config: LobbyConfig;
  readonly onChange: (config: LobbyConfig) => void;
  readonly onCreate: () => void;
}

/**
 * Le lobby à créer : un preset, ou des réglages sur mesure. Les onglets et
 * les lignes viennent des tables de `apps/shared` : rien n'est listé ici.
 */
export function LobbyForm({ config, onChange, onCreate }: LobbyFormProps) {
  const t = useTranslate();
  const tabs = lobbyFormTabs(config);
  const rows = lobbyFormRows(config);
  const summary = lobbyPresetSummary(config);
  return (
    <div className="grid gap-4">
      <Tabs
        value={config.preset}
        onValueChange={(preset: number) =>
          onChange(selectLobbyPreset(config, preset))
        }
      >
        <TabsList className="w-full">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.preset} value={tab.preset}>
              {t(tab.label)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {summary && (
        <p className="rounded-lg bg-background/40 px-3 py-4 text-center text-sm text-muted-foreground">
          {t(summary)}
        </p>
      )}
      {rows.length > 0 && (
        <ul className="grid gap-1.5">
          {rows.map((row) => {
            const setting = t(row.label);
            return (
              <li key={row.key} className="flex items-center gap-2 text-sm">
                <span className="mr-auto">{setting}</span>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={t("lobby:form.decrease", { setting })}
                  disabled={!row.canDecrease}
                  onClick={() => onChange(stepLobbyConfig(config, row.key, -1))}
                >
                  <Minus aria-hidden />
                </Button>
                <span className="w-16 text-center font-medium tabular-nums">
                  {t(row.text)}
                </span>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={t("lobby:form.increase", { setting })}
                  disabled={!row.canIncrease}
                  onClick={() => onChange(stepLobbyConfig(config, row.key, 1))}
                >
                  <Plus aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <Button size="lg" className="h-10" onClick={onCreate}>
        <Plus aria-hidden />
        {t("lobby:form.create")}
      </Button>
    </div>
  );
}
