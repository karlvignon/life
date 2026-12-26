import type { AccountDto, AuthErrorCode } from "@/server/src/contracts/account";

/** Le compte du joueur, tel que le serveur le lui montre. */
export type Account = AccountDto;

export interface SignUp {
  readonly email: string;
  readonly password: string;
  readonly displayName: string;
}

/** Ce qu'a donné une inscription ou une connexion. */
export type AccountOutcome =
  | { readonly ok: true; readonly account: Account }
  | { readonly ok: false; readonly issue: AuthErrorCode };

/**
 * Le compte de ce client auprès du serveur. Une fois connecté, tout ce que
 * fait le `Matchmaker` du même serveur l'est sous ce compte.
 *
 * Chaque méthode échoue (promesse rejetée) si le serveur est injoignable :
 * ce n'est pas un refus, il n'a rien répondu.
 */
export interface Accounts {
  /**
   * Le compte de la dernière connexion, si le serveur le reconnaît encore ;
   * `null` s'il faut se connecter.
   */
  restore(): Promise<Account | null>;
  register(signUp: SignUp): Promise<AccountOutcome>;
  signIn(email: string, password: string): Promise<AccountOutcome>;
  /** Oublie le compte sur ce client. */
  signOut(): Promise<void>;
}
