import { createServer } from "node:net";
import { matchMaker } from "@colyseus/core";
import { createGameServer } from "../../app.config";
import type { MatchState } from "../../engine/types";
import { LOOPBACK_HOST } from "../../ServerEnv";
import { memoryServices } from "../../services/Testing/memoryServices";
import type { Services } from "../../services/services";

export interface TestServer {
  /** Adresse à donner à un client. */
  readonly url: string;
  /** Les services du serveur : ses comptes sont en mémoire. */
  readonly services: Services;
  /**
   * Ouvre un compte et renvoie son jeton : ce qu'un client doit présenter
   * pour entrer dans une salle.
   */
  signUp(displayName?: string): Promise<{ accountId: string; token: string }>;
  /**
   * La partie d'une room, telle que son moteur la tient : ce que ses clients
   * doivent finir par montrer. `null` tant qu'elle n'est pas lancée.
   */
  matchOf(roomId: string): MatchState | null;
  /** Sessions des clients d'une salle, dans leur ordre d'arrivée. */
  sessionsOf(roomId: string): string[];
  /**
   * Coupe la connexion d'un client comme le ferait une panne de réseau :
   * sans au revoir.
   */
  drop(roomId: string, sessionId: string): void;
  stop(): Promise<void>;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, LOOPBACK_HOST, () => {
      const address = probe.address();
      const port = typeof address === "object" && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

/** Lance un vrai serveur de jeu sur un port libre de la boucle locale. */
export async function startTestServer(options: {
  readonly dev: boolean;
}): Promise<TestServer> {
  const port = await freePort();
  const services = memoryServices();
  const server = createGameServer({ ...options, services, standalone: false });
  await server.listen(port, LOOPBACK_HOST);
  let accounts = 0;
  return {
    url: `http://${LOOPBACK_HOST}:${port}`,
    services,
    async signUp(displayName = "Player") {
      accounts += 1;
      const account = await services.accounts.create({
        email: `player-${accounts}@life.test`,
        // Personne ne se connecte par mot de passe à ce compte.
        passwordHash: "",
        displayName,
      });
      if (!account) throw new Error("test account already exists");
      const token = await services.auth.issueToken(account.id);
      return { accountId: account.id, token };
    },
    matchOf: (roomId) =>
      // Le moteur est privé : seul un test le regarde par-dessus la room.
      (
        matchMaker.getLocalRoomById(roomId) as unknown as {
          engine: { state: MatchState } | null;
        }
      ).engine?.state ?? null,
    sessionsOf: (roomId) =>
      matchMaker
        .getLocalRoomById(roomId)
        .clients.map((client) => client.sessionId),
    drop(roomId, sessionId) {
      const client = matchMaker
        .getLocalRoomById(roomId)
        .clients.getById(sessionId);
      if (!client) throw new Error(`no client ${sessionId} in room ${roomId}`);
      // `ref` est la socket `ws` du transport : `terminate` la ferme net.
      (client.ref as unknown as { terminate(): void }).terminate();
    },
    stop: () => server.gracefullyShutdown(false),
  };
}
