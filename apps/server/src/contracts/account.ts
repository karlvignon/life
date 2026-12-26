/**
 * Contrat des comptes, hors partie : ce que les routes `/auth/*` répondent,
 * et les bornes que le client peut vérifier avant d'envoyer.
 */

/** Un compte, tel que le serveur le montre à son propriétaire. */
export interface AccountDto {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
}

/** Réponse d'une inscription ou d'une connexion réussie. */
export interface SignedInDto {
  readonly user: AccountDto;
  /** À présenter ensuite pour entrer dans une room. */
  readonly token: string;
}

/** Longueur minimale d'un mot de passe : celle qu'exige `@colyseus/auth`. */
export const PASSWORD_MIN_LENGTH = 6;
export const DISPLAY_NAME_MIN_LENGTH = 2;
export const DISPLAY_NAME_MAX_LENGTH = 24;

/**
 * Pourquoi une inscription ou une connexion est refusée (`{ error }`). Les
 * quatre premiers codes sont ceux de `@colyseus/auth`.
 */
export const AUTH_ERROR = {
  emailMalformed: "email_malformed",
  passwordTooShort: "password_too_short",
  emailTaken: "email_already_in_use",
  invalidCredentials: "invalid_credentials",
  displayNameInvalid: "display_name_invalid",
  /** Le serveur ne peut pas répondre : rien à corriger côté joueur. */
  unavailable: "unavailable",
} as const;

export type AuthErrorCode = (typeof AUTH_ERROR)[keyof typeof AUTH_ERROR];

/**
 * Le refus que porte la réponse d'une route de compte, `null` si elle n'en
 * nomme aucun. Le code est seul (`invalid_credentials`) ou dans une phrase
 * de validation (`[body.email] email_malformed; …`) : le premier compte.
 */
export function readAuthErrorCode(message: unknown): AuthErrorCode | null {
  if (typeof message !== "string") return null;
  let first: AuthErrorCode | null = null;
  let position = Infinity;
  for (const code of Object.values(AUTH_ERROR)) {
    const found = message.search(new RegExp(`\\b${code}\\b`));
    if (found >= 0 && found < position) {
      first = code;
      position = found;
    }
  }
  return first;
}

/**
 * Le pseudo tel qu'il est gardé (sans espace autour, ni espaces répétés),
 * `null` s'il n'est pas acceptable.
 */
export function readDisplayName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  return name.length >= DISPLAY_NAME_MIN_LENGTH &&
    name.length <= DISPLAY_NAME_MAX_LENGTH
    ? name
    : null;
}
