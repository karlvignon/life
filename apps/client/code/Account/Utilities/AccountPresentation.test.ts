import { describe, expect, it } from "vitest";
import {
  AUTH_ERROR,
  DISPLAY_NAME_MAX_LENGTH,
  DISPLAY_NAME_MIN_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/shared/contracts/account";
import { translate } from "../../Core/I18n/translate";
import {
  describeAccountIssue,
  signInIssue,
  signUpIssue,
} from "./AccountPresentation";

const VALID = {
  email: "ada@life.test",
  password: "p".repeat(PASSWORD_MIN_LENGTH),
  displayName: "x".repeat(DISPLAY_NAME_MIN_LENGTH),
};

describe("signUpIssue", () => {
  it("lets a complete sign-up through, at the bounds of the contract", () => {
    expect(signUpIssue(VALID)).toBeNull();
    expect(
      signUpIssue({
        ...VALID,
        email: "  ada@life.test ",
        displayName: ` ${"x".repeat(DISPLAY_NAME_MAX_LENGTH)} `,
      }),
    ).toBeNull();
  });

  it.each([
    ["", AUTH_ERROR.emailMalformed],
    ["ada", AUTH_ERROR.emailMalformed],
    ["ada@life", AUTH_ERROR.emailMalformed],
    ["ada @life.test", AUTH_ERROR.emailMalformed],
  ])("stops the e-mail %j", (email, issue) => {
    expect(signUpIssue({ ...VALID, email })).toBe(issue);
  });

  it("stops a password shorter than the contract allows", () => {
    const password = "p".repeat(PASSWORD_MIN_LENGTH - 1);
    expect(signUpIssue({ ...VALID, password })).toBe(
      AUTH_ERROR.passwordTooShort,
    );
  });

  it.each([
    "",
    "   ",
    "x".repeat(DISPLAY_NAME_MIN_LENGTH - 1),
    "x".repeat(DISPLAY_NAME_MAX_LENGTH + 1),
  ])("stops the display name %j", (displayName) => {
    expect(signUpIssue({ ...VALID, displayName })).toBe(
      AUTH_ERROR.displayNameInvalid,
    );
  });

  it("reports the first field that is wrong, in the order of the form", () => {
    expect(signUpIssue({ email: "", password: "", displayName: "" })).toBe(
      AUTH_ERROR.emailMalformed,
    );
    expect(signUpIssue({ ...VALID, password: "", displayName: "" })).toBe(
      AUTH_ERROR.passwordTooShort,
    );
  });
});

describe("signInIssue", () => {
  it("only stops a sign-in that has an empty field", () => {
    expect(signInIssue("ada@life.test", "x")).toBeNull();
    expect(signInIssue("  ", "x")).toBe(AUTH_ERROR.invalidCredentials);
    expect(signInIssue("ada@life.test", "")).toBe(
      AUTH_ERROR.invalidCredentials,
    );
  });
});

describe("describeAccountIssue", () => {
  it("has a sentence for every refusal the server can answer", () => {
    for (const code of Object.values(AUTH_ERROR)) {
      expect(translate(describeAccountIssue(code))).toMatch(/\w/);
    }
  });

  it("names its sentence by key, and gives it the bounds of the contract", () => {
    expect(describeAccountIssue(AUTH_ERROR.passwordTooShort)).toEqual({
      key: "account:issue.passwordTooShort",
      params: { minimum: PASSWORD_MIN_LENGTH },
    });
    expect(
      translate(describeAccountIssue(AUTH_ERROR.displayNameInvalid)),
    ).toContain(String(DISPLAY_NAME_MAX_LENGTH));
  });
});
