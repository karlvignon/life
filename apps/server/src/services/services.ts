import {
  createAccountService,
  type AccountService,
} from "./account/account.service";
import { createAuthService, type AuthService } from "./account/auth.service";
import {
  createCollectionService,
  type CollectionService,
} from "./account/collection.service";
import { createDeckService, type DeckService } from "./account/deck.service";
import type { Database } from "./db/client";

/** Ce que le serveur garde hors des parties, remis à qui en a besoin. */
export interface Services {
  readonly accounts: AccountService;
  readonly auth: AuthService;
  /** Cartes créées par les comptes. */
  readonly collection: CollectionService;
  readonly decks: DeckService;
}

/** Ce qui se garde : les services qui ne font que lire et écrire. */
export type Stores = Pick<Services, "accounts" | "collection" | "decks">;

/** Les services d'un serveur réel, sur sa base Postgres. */
export function createServices(options: {
  readonly db: Database;
  readonly jwtSecret: string;
}): Services {
  const { db } = options;
  return assembleServices(
    {
      accounts: createAccountService(db),
      collection: createCollectionService(db),
      decks: createDeckService(db),
    },
    options.jwtSecret,
  );
}

/** Les services par-dessus ce qui est gardé, où que ce le soit. */
export function assembleServices(stores: Stores, jwtSecret: string): Services {
  return {
    ...stores,
    auth: createAuthService({ accounts: stores.accounts, jwtSecret }),
  };
}
