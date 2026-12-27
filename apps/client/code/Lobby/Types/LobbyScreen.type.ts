import type { LobbyView } from "@/shared/content/lobby";
import type { PlayerId } from "@/shared/content/players";
import type { LobbyMembership } from "./Matchmaker.type";
import type { Message } from "../../Core/I18n/Message";

/** Ce que l'écran d'avant-partie doit montrer. */
export type LobbyScreenState =
  | {
      readonly kind: "connecting";
      /** Tentatives déjà manquées : au-delà de zéro, le serveur ne répond pas. */
      readonly failures: number;
    }
  | {
      readonly kind: "browsing";
      readonly lobbies: ReadonlyArray<LobbyView>;
      /** Pourquoi la dernière demande n'a pas abouti ; `null` sinon. */
      readonly notice: Message | null;
      /** Pseudo du compte sous lequel ce client est connecté. */
      readonly signedInAs: string;
      /** Ce compte : il retrouve sa place dans une partie qu'il a quittée. */
      readonly playerId: PlayerId;
    }
  | {
      readonly kind: "waiting";
      /** `null` tant que l'état de la salle n'est pas arrivé. */
      readonly membership: LobbyMembership | null;
    };
