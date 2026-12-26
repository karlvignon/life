import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startTestServer, type TestServer } from "../rooms/Testing/testServer";
import {
  AUTH_ERROR,
  DISPLAY_NAME_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/shared/contracts/account";

let server: TestServer;

beforeEach(async () => {
  server = await startTestServer({ dev: false });
});
afterEach(() => server.stop());

interface Reply {
  readonly status: number;
  readonly body: {
    user?: Record<string, unknown>;
    token?: string;
    error?: string;
  };
  readonly headers: Headers;
}

async function call(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
): Promise<Reply> {
  const response = await fetch(`${server.url}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      // Comme le ferait un navigateur servi d'ailleurs.
      origin: "http://localhost:5173",
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? JSON.parse(text) : {},
    headers: response.headers,
  };
}

const ADA = {
  email: "ada@life.test",
  password: "correct horse",
  options: { displayName: "Ada" },
};
const register = (body: unknown = ADA) => call("POST", "/auth/register", body);
const login = (email: string, password: string) =>
  call("POST", "/auth/login", { email, password });

describe("account routes", () => {
  it("opens an account and answers with it and a token for it", async () => {
    const { status, body } = await register();

    expect(status).toBe(200);
    expect(body.user).toEqual({
      id: expect.any(String),
      email: ADA.email,
      displayName: "Ada",
    });
    expect(await server.services.auth.verifyToken(body.token)).toBe(
      body.user!.id,
    );
  });

  it("never stores nor returns the password", async () => {
    const { body } = await register();
    const stored = await server.services.accounts.findByEmail(ADA.email);

    expect(JSON.stringify(body)).not.toContain(ADA.password);
    expect(JSON.stringify(body)).not.toContain(stored!.passwordHash);
    expect(stored!.passwordHash).not.toContain(ADA.password);
    expect(stored!.passwordHash.startsWith("scrypt$")).toBe(true);
  });

  it("signs in with the same e-mail and password, whatever the case of the e-mail", async () => {
    const created = (await register()).body;

    const { status, body } = await login("ADA@life.test", ADA.password);

    expect(status).toBe(200);
    expect(body.user).toEqual(created.user);
    expect(await server.services.auth.verifyToken(body.token)).toBe(
      created.user!.id,
    );
  });

  it("refuses a wrong password and an unknown e-mail the same way", async () => {
    await register();

    const wrong = await login(ADA.email, "not the password");
    const unknown = await login("eve@life.test", ADA.password);

    expect(wrong.status).toBe(401);
    expect(wrong.body).toEqual({ error: AUTH_ERROR.invalidCredentials });
    expect(unknown.status).toBe(wrong.status);
    expect(unknown.body).toEqual(wrong.body);
  });

  it("keeps one account per e-mail", async () => {
    await register();

    const again = await register({ ...ADA, password: "another password" });

    expect(again.status).toBe(401);
    expect(again.body).toEqual({ error: AUTH_ERROR.emailTaken });
    // Le premier mot de passe reste le bon.
    expect((await login(ADA.email, ADA.password)).status).toBe(200);
  });

  it.each([
    ["a malformed e-mail", { ...ADA, email: "ada" }],
    [
      "a short password",
      { ...ADA, password: "p".repeat(PASSWORD_MIN_LENGTH - 1) },
    ],
    ["no display name", { email: ADA.email, password: ADA.password }],
    ["a blank display name", { ...ADA, options: { displayName: "  " } }],
    [
      "a display name too long",
      {
        ...ADA,
        options: { displayName: "x".repeat(DISPLAY_NAME_MAX_LENGTH + 1) },
      },
    ],
  ])("opens no account with %s", async (_label, body) => {
    const { status, body: reply } = await register(body);

    expect(status).toBeGreaterThanOrEqual(400);
    expect(reply.token).toBeUndefined();
    expect(await server.services.accounts.findByEmail(ADA.email)).toBeNull();
  });

  it("accepts the shortest password the contract allows", async () => {
    const password = "p".repeat(PASSWORD_MIN_LENGTH);

    expect((await register({ ...ADA, password })).status).toBe(200);
    expect((await login(ADA.email, password)).status).toBe(200);
  });

  it("says who a token belongs to, and nothing without a valid one", async () => {
    const { body } = await register();

    const mine = await call("GET", "/auth/userdata", undefined, body.token);
    expect(mine.status).toBe(200);
    expect(mine.body.user).toEqual(body.user);

    expect((await call("GET", "/auth/userdata")).status).toBe(401);
    expect(
      (await call("GET", "/auth/userdata", undefined, `${body.token}x`)).status,
    ).toBe(401);
  });

  it("does not serve the sign-in ways the game does not offer", async () => {
    for (const [method, path, body] of [
      ["POST", "/auth/anonymous", {}],
      ["POST", "/auth/forgot-password", { email: ADA.email }],
      ["GET", "/auth/provider/google", undefined],
    ] as const) {
      const { status, body: reply } = await call(method, path, body);
      expect(status, path).toBe(404);
      expect(reply.token, path).toBeUndefined();
    }
  });

  it("answers a page served from another origin", async () => {
    const preflight = await call("OPTIONS", "/auth/login");
    const reply = await register();

    expect(preflight.status).toBeLessThan(300);
    expect(reply.headers.get("access-control-allow-origin")).toBeTruthy();
  });
});
