import type { AuthErrorCode } from "@/server/src/contracts/account";

/** Ce que l'écran de connexion doit montrer. */
export interface AccountScreenState {
  readonly kind: "signedOut";
  /** Pourquoi la dernière demande n'a pas abouti ; `null` sinon. */
  readonly issue: AuthErrorCode | null;
  /** Une demande est partie : on attend la réponse du serveur. */
  readonly busy: boolean;
}
