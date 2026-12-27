import {
  AUTH_ERROR,
  DISPLAY_NAME_MAX_LENGTH,
  DISPLAY_NAME_MIN_LENGTH,
  PASSWORD_MIN_LENGTH,
  readDisplayName,
  type AuthErrorCode,
} from "@/shared/contracts/account";
import { message, type Message } from "../../Core/I18n/Message";
import type { SignUp } from "../Types/Accounts.type";

const ISSUE_MESSAGES: Readonly<Record<AuthErrorCode, Message>> = {
  [AUTH_ERROR.emailMalformed]: message("account:issue.emailMalformed"),
  [AUTH_ERROR.passwordTooShort]: message("account:issue.passwordTooShort", {
    minimum: PASSWORD_MIN_LENGTH,
  }),
  [AUTH_ERROR.emailTaken]: message("account:issue.emailTaken"),
  [AUTH_ERROR.invalidCredentials]: message("account:issue.invalidCredentials"),
  [AUTH_ERROR.displayNameInvalid]: message("account:issue.displayNameInvalid", {
    minimum: DISPLAY_NAME_MIN_LENGTH,
    maximum: DISPLAY_NAME_MAX_LENGTH,
  }),
  [AUTH_ERROR.unavailable]: message("account:issue.unavailable"),
};

/** Ce que l'écran dit d'un refus. */
export function describeAccountIssue(code: AuthErrorCode): Message {
  return ISSUE_MESSAGES[code];
}

/** Une adresse plausible. Le serveur a le dernier mot. */
export function looksLikeEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Ce qui empêche d'envoyer cette inscription, `null` si rien : inutile de
 * déranger le serveur pour un refus qu'on connaît déjà.
 */
export function signUpIssue(signUp: SignUp): AuthErrorCode | null {
  if (!looksLikeEmail(signUp.email)) return AUTH_ERROR.emailMalformed;
  if (signUp.password.length < PASSWORD_MIN_LENGTH) {
    return AUTH_ERROR.passwordTooShort;
  }
  if (readDisplayName(signUp.displayName) === null) {
    return AUTH_ERROR.displayNameInvalid;
  }
  return null;
}

/**
 * Ce qui empêche d'envoyer cette connexion. Un champ vide ne peut pas être
 * le bon : le refus est celui du serveur, sans l'appeler.
 */
export function signInIssue(
  email: string,
  password: string,
): AuthErrorCode | null {
  return email.trim() === "" || password === ""
    ? AUTH_ERROR.invalidCredentials
    : null;
}
