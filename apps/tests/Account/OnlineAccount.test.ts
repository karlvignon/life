import { afterEach, describe, expect, it } from "vitest";
import { AppFlow, type AppScreen } from "@/game/code/App/AppFlow";
import { connectColyseus } from "@/game/code/Lobby/main";
import {
  AUTH_ERROR,
  DISPLAY_NAME_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/server/src/contracts/account";
import { DEFAULT_LOBBY_CONFIG } from "@/server/src/content/lobbyConfig";
import {
  startTestServer,
  type TestServer,
} from "@/server/src/rooms/Testing/testServer";

/**
 * Les comptes d'un bout à l'autre : le client du jeu contre un vrai serveur,
 * dont seuls les comptes sont en mémoire.
 */

const ADA = {
  email: "ada@life.test",
  password: "correct horse",
  displayName: "Ada",
};

let server: TestServer | undefined;
const cleanups: (() => unknown)[] = [];

async function serve(): Promise<TestServer> {
  server = await startTestServer({ dev: false });
  return server;
}

/**
 * Un client qui n'a jamais vu ce serveur. Hors navigateur le SDK garde son
 * jeton dans une mémoire commune à tous ses clients : on repart de zéro.
 */
async function freshClient(url: string) {
  const connection = connectColyseus(url);
  await connection.accounts.signOut();
  return connection;
}

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  await server?.stop();
  server = undefined;
});

async function until(condition: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 4000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

describe("online account", () => {
  it("opens an account and is signed in to it from then on", async () => {
    const { url } = await serve();
    const { accounts } = await freshClient(url);
    expect(await accounts.restore()).toBeNull();

    const outcome = await accounts.register(ADA);

    expect(outcome).toEqual({
      ok: true,
      account: {
        id: expect.any(String),
        email: ADA.email,
        displayName: ADA.displayName,
      },
    });
    expect(await accounts.restore()).toEqual(
      outcome.ok ? outcome.account : null,
    );
  });

  it("signs in to the same account from another client", async () => {
    const { url } = await serve();
    const first = await (await freshClient(url)).accounts.register(ADA);
    const { accounts } = await freshClient(url);

    const outcome = await accounts.signIn(ADA.email, ADA.password);

    expect(outcome).toEqual(first);
    expect(await accounts.restore()).toMatchObject({ email: ADA.email });
  });

  it("forgets the account on sign-out", async () => {
    const { url } = await serve();
    const { accounts } = await freshClient(url);
    await accounts.register(ADA);

    await accounts.signOut();

    expect(await accounts.restore()).toBeNull();
  });

  it.each([
    ["a wrong password", { ...ADA, password: "not the password" }],
    ["an unknown e-mail", { ...ADA, email: "eve@life.test" }],
  ])("refuses to sign in with %s", async (_label, { email, password }) => {
    const { url } = await serve();
    const { accounts } = await freshClient(url);
    await accounts.register(ADA);
    await accounts.signOut();

    expect(await accounts.signIn(email, password)).toEqual({
      ok: false,
      issue: AUTH_ERROR.invalidCredentials,
    });
    expect(await accounts.restore()).toBeNull();
  });

  it.each([
    ["an e-mail already taken", ADA, AUTH_ERROR.emailTaken],
    ["a malformed e-mail", { ...ADA, email: "eve" }, AUTH_ERROR.emailMalformed],
    [
      "a password too short",
      {
        ...ADA,
        email: "eve@life.test",
        password: "p".repeat(PASSWORD_MIN_LENGTH - 1),
      },
      AUTH_ERROR.passwordTooShort,
    ],
    [
      "a display name too long",
      {
        ...ADA,
        email: "eve@life.test",
        displayName: "x".repeat(DISPLAY_NAME_MAX_LENGTH + 1),
      },
      AUTH_ERROR.displayNameInvalid,
    ],
  ])("refuses to open an account with %s", async (_label, signUp, issue) => {
    const { url } = await serve();
    await (await freshClient(url)).accounts.register(ADA);
    const { accounts } = await freshClient(url);

    expect(await accounts.register(signUp)).toEqual({ ok: false, issue });
    expect(await accounts.restore()).toBeNull();
  });

  it("no longer knows an account the server has forgotten", async () => {
    const first = await serve();
    const { accounts } = await freshClient(first.url);
    await accounts.register(ADA);
    await first.stop();
    // Un autre serveur à la place, avec d'autres comptes.
    const second = await serve();
    const again = connectColyseus(second.url);

    expect(await again.accounts.restore()).toBeNull();
    // Le jeton périmé est jeté : la question n'est pas reposée au serveur.
    await second.stop();
    server = undefined;
    expect(await again.accounts.restore()).toBeNull();
  });

  it("fails, rather than refuses, when the server is unreachable", async () => {
    const { url, stop } = await serve();
    const { accounts } = await freshClient(url);
    await accounts.register(ADA);
    await stop();
    server = undefined;

    await expect(accounts.restore()).rejects.toThrow();
    await expect(accounts.signIn(ADA.email, ADA.password)).rejects.toThrow();
    await expect(accounts.register(ADA)).rejects.toThrow();
  });

  it("opens no lobby and no list to a client without an account", async () => {
    const { url } = await serve();
    const { matchmaker } = await freshClient(url);

    await expect(matchmaker.browse()).rejects.toThrow();
    await expect(matchmaker.create(DEFAULT_LOBBY_CONFIG)).rejects.toThrow();
  });
});

describe("online application flow — accounts", () => {
  it("asks for an account, then shows the lobbies and opens one", async () => {
    const { url } = await serve();
    const screens: AppScreen[] = [];
    const flow = new AppFlow({
      ...(await freshClient(url)),
      show: (screen) => screens.push(screen),
      startGame: () => ({ destroy: () => undefined }),
    });
    cleanups.push(() => flow.stop());

    await flow.start();
    expect(screens.at(-1)).toEqual({
      kind: "signedOut",
      issue: null,
      busy: false,
    });

    await flow.signIn(ADA.email, ADA.password);
    expect(screens.at(-1)).toEqual({
      kind: "signedOut",
      issue: AUTH_ERROR.invalidCredentials,
      busy: false,
    });

    await flow.register(ADA);
    expect(screens.at(-1)).toEqual({
      kind: "browsing",
      lobbies: [],
      notice: null,
      signedInAs: ADA.displayName,
      playerId: expect.any(String),
    });

    await flow.createLobby(DEFAULT_LOBBY_CONFIG);
    await until(
      () =>
        screens.at(-1)?.kind === "waiting" &&
        (screens.at(-1) as { membership: unknown }).membership !== null,
      "the room",
    );

    await flow.signOut();
    expect(screens.at(-1)).toEqual({
      kind: "signedOut",
      issue: null,
      busy: false,
    });
  });
});
