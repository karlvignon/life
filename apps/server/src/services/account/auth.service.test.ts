import { JWT } from "@colyseus/auth";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AccountService } from "./account.service";
import { AUTH_ERROR } from "@/shared/contracts/account";
import { createAuthService } from "./auth.service";
import { memoryAccounts } from "./Testing/memoryAccounts";

const SECRET = "a-secret-for-these-tests";

async function setup(accounts: AccountService = memoryAccounts()) {
  const auth = createAuthService({ accounts, jwtSecret: SECRET });
  const account = (await accounts.create({
    email: "ada@life.test",
    passwordHash: "scrypt$00$11",
    displayName: "Ada",
  }))!;
  return { accounts, auth, account };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("verifyToken", () => {
  it("names the account a token was issued for", async () => {
    const { auth, account } = await setup();

    expect(await auth.verifyToken(await auth.issueToken(account.id))).toBe(
      account.id,
    );
  });

  it("carries the account id in the token, and nothing else about it", async () => {
    const { auth, account } = await setup();

    const payload = JWT.decode(await auth.issueToken(account.id));

    expect(payload).toEqual({
      accountId: account.id,
      iat: expect.any(Number),
      exp: expect.any(Number),
    });
  });

  it.each([
    ["no token", async () => undefined],
    ["an empty token", async () => ""],
    ["something that is not a token", async () => "not-a-token"],
    [
      "a token whose signature was altered",
      async (accountId: string) => {
        const token = await JWT.sign({ accountId });
        return `${token.slice(0, -4)}AAAA`;
      },
    ],
    [
      "a token whose account does not exist",
      async () =>
        JWT.sign({ accountId: "00000000-0000-4000-8000-000000000000" }),
    ],
    ["a token that names no account", async () => JWT.sign({ sub: "ada" })],
    [
      "an account id that is not a string",
      async () => JWT.sign({ accountId: 42 }),
    ],
    [
      "an expired token",
      async (accountId: string) => JWT.sign({ accountId }, { expiresIn: -1 }),
    ],
  ])("rejects %s", async (_label, forge) => {
    const { auth, account } = await setup();

    await expect(auth.verifyToken(await forge(account.id))).rejects.toThrow(
      AUTH_ERROR.invalidCredentials,
    );
  });

  it("rejects a token signed before the secret changed", async () => {
    const { auth, account, accounts } = await setup();
    const token = await auth.issueToken(account.id);

    const rotated = createAuthService({ accounts, jwtSecret: `${SECRET}-2` });

    await expect(rotated.verifyToken(token)).rejects.toThrow(
      AUTH_ERROR.invalidCredentials,
    );
  });
});

describe("auth callbacks", () => {
  it("hands the stored hash to the password check, under the name it expects", async () => {
    const { auth, account } = await setup();

    expect(await auth.callbacks.onFindUserByEmail("ADA@life.test")).toEqual({
      ...account,
      password: "scrypt$00$11",
    });
    expect(await auth.callbacks.onFindUserByEmail("eve@life.test")).toBeNull();
  });

  it("opens the account with a tidied display name", async () => {
    const { auth, accounts } = await setup();

    await auth.callbacks.onRegisterWithEmailAndPassword(
      "eve@life.test",
      "scrypt$22$33",
      { displayName: "  Eve   of  Eden " },
    );

    expect(await accounts.findByEmail("eve@life.test")).toMatchObject({
      displayName: "Eve of Eden",
      passwordHash: "scrypt$22$33",
    });
  });

  it("refuses an e-mail that already has an account", async () => {
    const { auth } = await setup();

    await expect(
      auth.callbacks.onRegisterWithEmailAndPassword(
        "ada@life.test",
        "scrypt$22$33",
        { displayName: "Eve" },
      ),
    ).rejects.toThrow(AUTH_ERROR.emailTaken);
  });

  it("says nothing of a storage failure but that it is unavailable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken = (): Promise<never> =>
      Promise.reject(new Error("connect ECONNREFUSED 10.0.0.7:5432"));
    const { auth, account } = await setup();
    const down = createAuthService({
      accounts: { findByEmail: broken, findById: broken, create: broken },
      jwtSecret: SECRET,
    });

    for (const attempt of [
      () => down.callbacks.onFindUserByEmail("ada@life.test"),
      () =>
        down.callbacks.onRegisterWithEmailAndPassword("eve@life.test", "h", {
          displayName: "Eve",
        }),
      async () => down.verifyToken(await auth.issueToken(account.id)),
    ]) {
      const error = await attempt().then(
        () => null,
        (reason: Error) => reason,
      );
      expect(error?.message).toBe(AUTH_ERROR.unavailable);
    }
  });
});
