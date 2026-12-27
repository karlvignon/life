import { eq } from "drizzle-orm";
import type { AccountDto } from "@/shared/contracts/account";
import type { Database } from "../db/client";
import { accounts } from "../db/tables";

/** Un compte, tel que le reste du serveur le connaît. */
export type Account = AccountDto;

/** Un compte avec de quoi vérifier son mot de passe. Ne sort pas du serveur. */
export interface AccountCredentials extends Account {
  readonly passwordHash: string;
}

export interface NewAccount {
  readonly email: string;
  readonly passwordHash: string;
  readonly displayName: string;
}

/** Les comptes, où qu'ils soient gardés. */
export interface AccountService {
  findByEmail(email: string): Promise<AccountCredentials | null>;
  findById(id: string): Promise<Account | null>;
  /** Crée le compte ; `null` si cet e-mail en a déjà un. */
  create(account: NewAccount): Promise<Account | null>;
}

/** Un e-mail tel qu'il est gardé et comparé : sans casse ni espace autour. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Forme d'un identifiant de compte : toute autre chaîne ne désigne personne. */
const ACCOUNT_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Faux pour une chaîne qu'aucun compte ne peut avoir pour identifiant. */
export function isAccountId(id: string): boolean {
  return ACCOUNT_ID.test(id);
}

/** Code Postgres d'une valeur déjà prise sur une colonne unique. */
const UNIQUE_VIOLATION = "23505";

const PUBLIC = {
  id: accounts.id,
  email: accounts.email,
  displayName: accounts.displayName,
};

/** Les comptes en base Postgres. */
export function createAccountService(db: Database): AccountService {
  return {
    async findByEmail(email) {
      const [found] = await db
        .select({ ...PUBLIC, passwordHash: accounts.passwordHash })
        .from(accounts)
        .where(eq(accounts.email, normalizeEmail(email)))
        .limit(1);
      return found ?? null;
    },
    async findById(id) {
      // Postgres refuse de comparer un uuid à une chaîne qui n'en est pas un.
      if (!isAccountId(id)) return null;
      const [found] = await db
        .select(PUBLIC)
        .from(accounts)
        .where(eq(accounts.id, id))
        .limit(1);
      return found ?? null;
    },
    async create({ email, passwordHash, displayName }) {
      try {
        const [created] = await db
          .insert(accounts)
          .values({ email: normalizeEmail(email), passwordHash, displayName })
          .returning(PUBLIC);
        return created ?? null;
      } catch (error) {
        // Deux inscriptions en même temps : la base tranche.
        if (isUniqueViolation(error)) return null;
        throw error;
      }
    },
  };
}

/** Drizzle enveloppe l'erreur du pilote : le code est sur elle ou sa cause. */
function isUniqueViolation(error: unknown): boolean {
  let current = error as { code?: unknown; cause?: unknown } | undefined;
  for (let depth = 0; current && depth < 5; depth += 1) {
    if (current.code === UNIQUE_VIOLATION) return true;
    current = current.cause as typeof current;
  }
  return false;
}
