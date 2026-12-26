import {
  AUTH_ERROR,
  DISPLAY_NAME_MAX_LENGTH,
  DISPLAY_NAME_MIN_LENGTH,
  PASSWORD_MIN_LENGTH,
  readDisplayName,
  type AuthErrorCode,
} from "@/server/src/contracts/account";
import type { SignUp } from "../Types/Accounts.type";

/** Ce que l'écran dit d'un refus. */
export const ACCOUNT_ISSUE_TEXT: Readonly<Record<AuthErrorCode, string>> = {
  [AUTH_ERROR.emailMalformed]: "This e-mail address is not valid",
  [AUTH_ERROR.passwordTooShort]: `The password needs at least ${PASSWORD_MIN_LENGTH} characters`,
  [AUTH_ERROR.emailTaken]: "This e-mail address already has an account",
  [AUTH_ERROR.invalidCredentials]: "Wrong e-mail address or password",
  [AUTH_ERROR.displayNameInvalid]: `The name needs ${DISPLAY_NAME_MIN_LENGTH} to ${DISPLAY_NAME_MAX_LENGTH} characters`,
  [AUTH_ERROR.unavailable]: "The server did not answer, try again",
};

/** Une adresse plausible. Le serveur a le dernier mot. */
function looksLikeEmail(email: string): boolean {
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
