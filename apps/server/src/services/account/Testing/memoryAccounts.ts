import { randomUUID } from "node:crypto";
import {
  normalizeEmail,
  type AccountCredentials,
  type AccountService,
} from "../account.service";

/**
 * Les comptes en mémoire, pour les tests qui n'ont pas de base. Mêmes
 * réponses que `createAccountService` : les deux passent la même suite
 * (`accountServiceContract`).
 */
export function memoryAccounts(): AccountService {
  const byEmail = new Map<string, AccountCredentials>();
  const publicOf = ({ id, email, displayName }: AccountCredentials) => ({
    id,
    email,
    displayName,
  });
  return {
    async findByEmail(email) {
      return byEmail.get(normalizeEmail(email)) ?? null;
    },
    async findById(id) {
      for (const account of byEmail.values()) {
        if (account.id === id.toLowerCase()) return publicOf(account);
      }
      return null;
    },
    async create({ email, passwordHash, displayName }) {
      const key = normalizeEmail(email);
      if (byEmail.has(key)) return null;
      const account = {
        id: randomUUID(),
        email: key,
        passwordHash,
        displayName,
      };
      byEmail.set(key, account);
      return publicOf(account);
    },
  };
}
