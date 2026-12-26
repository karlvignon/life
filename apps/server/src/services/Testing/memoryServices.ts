import { memoryAccounts } from "../account/Testing/memoryAccounts";
import { memoryCollection } from "../account/Testing/memoryCollection";
import { memoryDecks } from "../account/Testing/memoryDecks";
import { assembleServices, type Services, type Stores } from "../services";

/** Ce que garde un serveur sans base : tout est en mémoire. */
export function memoryStores(): Stores {
  return {
    accounts: memoryAccounts(),
    collection: memoryCollection(),
    decks: memoryDecks(),
  };
}

/** Les services d'un serveur sans base. */
export function memoryServices(jwtSecret = "test-secret"): Services {
  return assembleServices(memoryStores(), jwtSecret);
}
