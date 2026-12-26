/** Réglages du processus serveur. */
export interface ServerEnv {
  readonly port: number;
  /** Interface d'écoute. La boucle locale par défaut : rien n'entre du réseau. */
  readonly host: string;
  /** Serveur de développement : lobbies configurables, commandes de réglage. */
  readonly dev: boolean;
  /** Adresse de la base Postgres des comptes. */
  readonly databaseUrl: string;
  /** Secret qui signe les jetons de connexion. */
  readonly jwtSecret: string;
}

export const DEFAULT_PORT = 2567;
/** Boucle locale : le serveur n'est joignable que depuis sa propre machine. */
export const LOOPBACK_HOST = "127.0.0.1";
/** La base de `docker-compose.yml` (`npm run db:up`). */
export const DEV_DATABASE_URL = "postgres://life:life@127.0.0.1:5113/life";
/** Connu de tous : il ne signe que les jetons d'un serveur de développement. */
export const DEV_JWT_SECRET = "life-dev-secret";
/** En dessous, un secret se devine. */
export const MINIMUM_JWT_SECRET_LENGTH = 32;

/**
 * Lit les réglages du serveur dans son environnement. C'est le seul endroit
 * qui le consulte :
 *
 * - `PORT` : port d'écoute (2567 par défaut) ;
 * - `LIFE_HOST` : interface d'écoute. Sans elle le serveur n'écoute que la
 *   boucle locale ; `0.0.0.0` l'ouvre au réseau ;
 * - `LIFE_DEV=1` : serveur de développement (posé par `npm run dev:server`) ;
 * - `DATABASE_URL` : base Postgres des comptes ;
 * - `JWT_SECRET` : secret des jetons de connexion.
 *
 * Un serveur de développement a une base et un secret par défaut. Tout autre
 * serveur doit recevoir les siens : il ne démarre pas sans eux.
 */
export function readServerEnv(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ServerEnv {
  const requested = env.PORT?.trim();
  const port = requested ? Number(requested) : DEFAULT_PORT;
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new RangeError(`PORT must be a port number, got "${env.PORT}"`);
  }
  const dev = env.LIFE_DEV === "1";
  const jwtSecret = required(env, "JWT_SECRET", dev ? DEV_JWT_SECRET : null);
  if (!dev && jwtSecret.length < MINIMUM_JWT_SECRET_LENGTH) {
    throw new RangeError(
      `JWT_SECRET must be at least ${MINIMUM_JWT_SECRET_LENGTH} characters long`,
    );
  }
  return {
    port,
    host: env.LIFE_HOST?.trim() || LOOPBACK_HOST,
    dev,
    databaseUrl: required(env, "DATABASE_URL", dev ? DEV_DATABASE_URL : null),
    jwtSecret,
  };
}

/**
 * Base Postgres sur laquelle les tests de services tournent : celle de
 * `DATABASE_URL`, `null` si la variable est absente. Ces tests se sautent
 * alors : `npm test` ne demande rien d'installé.
 */
export function readTestDatabaseUrl(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string | null {
  return env.DATABASE_URL?.trim() || null;
}

/** La valeur de cette variable, son défaut si elle est vide, sinon une erreur. */
function required(
  env: Readonly<Record<string, string | undefined>>,
  name: string,
  fallback: string | null,
): string {
  const value = env[name]?.trim() || fallback;
  if (!value) throw new Error(`${name} must be set outside a dev server`);
  return value;
}
