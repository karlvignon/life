import { describe, expect, it } from "vitest";
import {
  AUTH_ERROR,
  DISPLAY_NAME_MAX_LENGTH,
  DISPLAY_NAME_MIN_LENGTH,
  readAuthErrorCode,
  readDisplayName,
} from "./account";

describe("readAuthErrorCode", () => {
  it.each(Object.values(AUTH_ERROR))("reads the code %s on its own", (code) => {
    expect(readAuthErrorCode(code)).toBe(code);
  });

  it("finds the code inside a validation sentence, the first one first", () => {
    expect(readAuthErrorCode("[body.email] email_malformed")).toBe(
      AUTH_ERROR.emailMalformed,
    );
    expect(
      readAuthErrorCode(
        "[body.password] password_too_short; [body.email] email_malformed",
      ),
    ).toBe(AUTH_ERROR.passwordTooShort);
  });

  it.each([
    undefined,
    null,
    401,
    "",
    "Unauthorized",
    "connect ECONNREFUSED 127.0.0.1:2567",
    // Un code n'est pas un morceau de mot.
    "service_unavailable_now",
  ])("reads no code in %j", (message) => {
    expect(readAuthErrorCode(message)).toBeNull();
  });
});

describe("readDisplayName", () => {
  it.each([
    ["Ada", "Ada"],
    ["  Ada  ", "Ada"],
    ["Ada   Lovelace", "Ada Lovelace"],
    ["x".repeat(DISPLAY_NAME_MIN_LENGTH), "x".repeat(DISPLAY_NAME_MIN_LENGTH)],
    ["x".repeat(DISPLAY_NAME_MAX_LENGTH), "x".repeat(DISPLAY_NAME_MAX_LENGTH)],
  ])("keeps %j as %j", (given, kept) => {
    expect(readDisplayName(given)).toBe(kept);
  });

  it.each([
    undefined,
    null,
    42,
    "",
    "   ",
    "x".repeat(DISPLAY_NAME_MIN_LENGTH - 1),
    "x".repeat(DISPLAY_NAME_MAX_LENGTH + 1),
  ])("refuses %j", (given) => {
    expect(readDisplayName(given)).toBeNull();
  });
});
