import { Layers, LogOut } from "lucide-react";
import { useState } from "react";
import type { LobbyConfig } from "@/shared/content/lobbyConfig";
import type { LobbyScreenState } from "@/client/code/Lobby/Types/LobbyScreen.type";
import { presentBrowser } from "@/client/code/Lobby/Utilities/LobbyBrowserPresentation";
import { Notice } from "@/game-v2/code/Core/components/notice";
import { Panel } from "@/game-v2/code/Core/components/panel";
import { ScreenFrame } from "@/game-v2/code/Core/components/screen-frame";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { Button } from "@/game-v2/code/ui/button";
import { LobbyForm } from "./lobby-form";
import { LobbyList } from "./lobby-list";
import { TeamColumns } from "./team-columns";

interface LobbyBrowserScreenProps {
  readonly state: Extract<LobbyScreenState, { kind: "browsing" }>;
  /** Le dernier lobby demandé depuis ce navigateur. */
  readonly initialConfig: LobbyConfig;
  /** Ce client peut créer un lobby : c'est un outil de développement. */
  readonly canCreateLobby: boolean;
  readonly onJoin: (roomId: string, seat: number) => void;
  readonly onCreateLobby: (config: LobbyConfig) => void;
  readonly onOpenDeck: () => void;
  readonly onSignOut: () => void;
}

/** La liste des lobbies : en choisir un et y prendre une place, ou en créer un. */
export function LobbyBrowserScreen({
  state,
  initialConfig,
  canCreateLobby,
  onJoin,
  onCreateLobby,
  onOpenDeck,
  onSignOut,
}: LobbyBrowserScreenProps) {
  const t = useTranslate();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [config, setConfig] = useState(initialConfig);
  const browser = presentBrowser(
    state.lobbies,
    selectedId,
    page,
    state.playerId,
  );
  const { detail } = browser;
  const hasLobbies = browser.rows.length > 0;

  return (
    <ScreenFrame
      title={t("lobby:browser.title")}
      // Sans lobby, c'est le panneau qui le dit : pas deux fois.
      subtitle={hasLobbies ? t(browser.subtitle) : undefined}
      actions={
        <>
          <Button variant="secondary" onClick={onOpenDeck}>
            <Layers aria-hidden />
            {t("lobby:browser.deck")}
          </Button>
          <Button variant="ghost" onClick={onSignOut}>
            <LogOut aria-hidden />
            {t("lobby:browser.signOut", { name: state.signedInAs })}
          </Button>
        </>
      }
    >
      {state.notice && <Notice>{t(state.notice)}</Notice>}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel className="grid gap-5">
          {hasLobbies && (
            <LobbyList
              browser={browser}
              onSelect={setSelectedId}
              onChangePage={setPage}
            />
          )}
          {detail ? (
            <div className="grid gap-3">
              <div>
                <h2 className="text-lg font-semibold">{t(detail.name)}</h2>
                <p className="text-sm text-muted-foreground">
                  {t(detail.hint)}
                </p>
              </div>
              <TeamColumns
                teams={detail.teams}
                onSelectSeat={(seat) => onJoin(detail.roomId, seat)}
              />
            </div>
          ) : (
            hasLobbies && (
              <p className="text-sm text-muted-foreground">
                {t("lobby:browser.detail.none")}
              </p>
            )
          )}
          {!hasLobbies && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t(browser.subtitle)}
            </p>
          )}
        </Panel>
        {canCreateLobby && (
          <Panel className="grid gap-4">
            <h2 className="text-sm font-semibold tracking-wide text-primary uppercase">
              {t("lobby:form.title")}
            </h2>
            <LobbyForm
              config={config}
              onChange={setConfig}
              onCreate={() => onCreateLobby(config)}
            />
          </Panel>
        )}
      </div>
    </ScreenFrame>
  );
}
