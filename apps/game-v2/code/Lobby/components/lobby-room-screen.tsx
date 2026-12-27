import { DoorOpen, LoaderCircle, Play, WifiOff } from "lucide-react";
import type { LobbyScreenState } from "@/client/code/Lobby/Types/LobbyScreen.type";
import { presentLobby } from "@/client/code/Lobby/Utilities/LobbyPresentation";
import { Panel } from "@/game-v2/code/Core/components/panel";
import { ScreenFrame } from "@/game-v2/code/Core/components/screen-frame";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { Button } from "@/game-v2/code/ui/button";
import { TeamColumns } from "./team-columns";

interface LobbyRoomScreenProps {
  readonly state: Exclude<LobbyScreenState, { kind: "browsing" }>;
  readonly onTakeSeat: (seat: number) => void;
  readonly onLaunch: () => void;
  readonly onLeave: () => void;
}

/**
 * L'attente : celle du serveur, puis celle des autres joueurs dans la salle,
 * où chacun peut changer de place et où l'hôte lance la partie.
 */
export function LobbyRoomScreen({
  state,
  onTakeSeat,
  onLaunch,
  onLeave,
}: LobbyRoomScreenProps) {
  const t = useTranslate();
  const lobby = presentLobby(state);
  const isInRoom = state.kind === "waiting";
  const isUnreachable = state.kind === "connecting" && state.failures > 0;

  if (lobby.teams.length === 0) {
    return (
      <ScreenFrame
        title={t(lobby.title)}
        subtitle={t(lobby.subtitle)}
        width="narrow"
      >
        <div className="flex justify-center text-primary">
          {isUnreachable ? (
            <WifiOff className="size-8 text-warning" aria-hidden />
          ) : (
            <LoaderCircle className="size-8 animate-spin" aria-hidden />
          )}
        </div>
      </ScreenFrame>
    );
  }

  return (
    <ScreenFrame
      title={t(lobby.title)}
      subtitle={t(lobby.subtitle)}
      actions={
        isInRoom && (
          <Button variant="ghost" onClick={onLeave}>
            <DoorOpen aria-hidden />
            {t("lobby:room.leave")}
          </Button>
        )
      }
    >
      <Panel className="grid gap-5">
        <TeamColumns teams={lobby.teams} onSelectSeat={onTakeSeat} />
        {lobby.launch && (
          <Button
            size="lg"
            className="h-11 justify-self-center px-8 text-base"
            disabled={!lobby.launch.enabled}
            onClick={onLaunch}
          >
            <Play aria-hidden />
            {t(lobby.launch.label)}
          </Button>
        )}
      </Panel>
    </ScreenFrame>
  );
}
