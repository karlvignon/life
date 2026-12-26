import { JWT, type AuthSettings } from "@colyseus/auth";
import {
  AUTH_ERROR,
  readDisplayName,
  type AuthErrorCode,
} from "@/shared/contracts/account";
import type { Account, AccountService } from "./account.service";

/** Durée de vie d'un jeton : au-delà, le joueur se reconnecte. */
export const TOKEN_LIFETIME = "30d";

/** Ce que `@colyseus/auth` demande pour servir l'inscription et la connexion. */
export type AuthCallbacks = Pick<
  AuthSettings,
  | "onFindUserByEmail"
  | "onRegisterWithEmailAndPassword"
  | "onGenerateToken"
  | "onParseToken"
>;

export interface AuthService {
  /**
   * Le compte que désigne ce jeton. Rejette si le jeton est absent, faux,
   * périmé, ou si son compte n'existe plus.
   */
  verifyToken(token: string | undefined): Promise<string>;
  /** Un jeton pour ce compte, comme en donne la connexion. */
  issueToken(accountId: string): Promise<string>;
  /** À brancher sur les routes de `@colyseus/auth` (`http/account.routes.ts`). */
  readonly callbacks: AuthCallbacks;
}

export interface AuthOptions {
  readonly accounts: AccountService;
  /** Secret qui signe les jetons. */
  readonly jwtSecret: string;
}

/**
 * Inscription, connexion et jetons, par-dessus les comptes. Les mots de passe
 * sont hachés par `@colyseus/auth` (scrypt, un sel par mot de passe) avant
 * d'arriver ici.
 *
 * Le secret est celui de tout le processus : `@colyseus/auth` n'en connaît
 * qu'un.
 */
export function createAuthService({
  accounts,
  jwtSecret,
}: AuthOptions): AuthService {
  JWT.settings.secret = jwtSecret;

  /**
   * Une panne de la base ne dit rien d'elle au client : `@colyseus/auth` lui
   * renvoie le message de l'erreur tel quel.
   */
  const guarded = async <T>(work: () => Promise<T>): Promise<T> => {
    try {
      return await work();
    } catch (error) {
      if (error instanceof AuthError) throw error;
      console.error("account storage failed", error);
      throw new AuthError(AUTH_ERROR.unavailable);
    }
  };

  const issueToken = (accountId: string): Promise<string> =>
    JWT.sign({ accountId }, { expiresIn: TOKEN_LIFETIME });

  return {
    issueToken,
    async verifyToken(token) {
      if (!token) throw new AuthError(AUTH_ERROR.invalidCredentials);
      let accountId: unknown;
      try {
        ({ accountId } = await JWT.verify<{ accountId?: unknown }>(token));
      } catch {
        throw new AuthError(AUTH_ERROR.invalidCredentials);
      }
      if (typeof accountId !== "string") {
        throw new AuthError(AUTH_ERROR.invalidCredentials);
      }
      const account = await guarded(() => accounts.findById(accountId));
      if (!account) throw new AuthError(AUTH_ERROR.invalidCredentials);
      return account.id;
    },
    callbacks: {
      // `@colyseus/auth` compare le mot de passe au champ `password`, puis le
      // retire de ce qu'il renvoie au client.
      onFindUserByEmail: (email) =>
        guarded(async () => {
          const found = await accounts.findByEmail(email);
          if (!found) return null;
          const { passwordHash, ...account } = found;
          return { ...account, password: passwordHash };
        }),
      onRegisterWithEmailAndPassword: (email, passwordHash, options) =>
        guarded(async () => {
          const displayName = readDisplayName(
            (options as { displayName?: unknown } | undefined)?.displayName,
          );
          if (displayName === null) {
            throw new AuthError(AUTH_ERROR.displayNameInvalid);
          }
          const created = await accounts.create({
            email,
            passwordHash,
            displayName,
          });
          if (!created) throw new AuthError(AUTH_ERROR.emailTaken);
          return created;
        }),
      // Le jeton ne porte que l'identifiant : le reste se relit en base.
      onGenerateToken: (account) => issueToken((account as Account).id),
      onParseToken: (payload) =>
        guarded(async () => {
          const account =
            typeof payload.accountId === "string"
              ? await accounts.findById(payload.accountId)
              : null;
          if (!account) throw new AuthError(AUTH_ERROR.invalidCredentials);
          return account;
        }),
    },
  };
}

/** Un refus dont le message est un code de `AUTH_ERROR`, sûr à renvoyer. */
export class AuthError extends Error {
  constructor(code: AuthErrorCode) {
    super(code);
    this.name = "AuthError";
  }
}
