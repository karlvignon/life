import type { Room } from "@colyseus/core";
import type { AuthService } from "../services/account/auth.service";

/** Ce qu'une salle sait de qui la rejoint (`client.auth`). */
export interface ClientAuth {
  readonly accountId: string;
}

/**
 * Cette salle, fermée à qui n'a pas de compte : le jeton du client est
 * vérifié avant son entrée, et son compte se lit ensuite dans `client.auth`.
 */
export function authenticated<
  T extends abstract new (...args: never[]) => Room,
>(room: T, auth: AuthService): T {
  abstract class Authenticated extends (room as unknown as typeof Room) {
    static override async onAuth(token: string): Promise<ClientAuth> {
      return { accountId: await auth.verifyToken(token) };
    }
  }
  return Authenticated as unknown as T;
}
