/**
 * Où un client garde le jeton qui lui rend sa place après une coupure. Le
 * jeton vaut la place : il ne sort pas de la machine.
 */
export interface ReconnectionStore {
  load(): string | null;
  /** `null` oublie le jeton. */
  save(token: string | null): void;
}

/** Jeton gardé le temps du processus : un test, un client sans stockage. */
export function memoryReconnectionStore(): ReconnectionStore {
  let token: string | null = null;
  return {
    load: () => token,
    save: (next) => {
      token = next;
    },
  };
}

const STORAGE_KEY = "life.reconnection";

/**
 * Jeton gardé par l'onglet (`sessionStorage`) : il survit à un rechargement
 * de la page, pas à sa fermeture, et chaque onglet a le sien. Un stockage
 * refusé par le navigateur revient à ne rien garder.
 */
export function tabReconnectionStore(
  storage: Storage | undefined,
): ReconnectionStore {
  return {
    load() {
      try {
        return storage?.getItem(STORAGE_KEY) ?? null;
      } catch {
        return null;
      }
    },
    save(token) {
      try {
        if (token === null) storage?.removeItem(STORAGE_KEY);
        else storage?.setItem(STORAGE_KEY, token);
      } catch {
        // Sans stockage, une page rechargée reprend une place libre.
      }
    },
  };
}
