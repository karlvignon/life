import { describe, expect, it } from "vitest";
import type { AccountService } from "../account.service";

/** Domaine des comptes que cette suite ouvre : à lui seul, il les désigne. */
export const TEST_EMAIL_DOMAIN = "@contract.life.test";

let sequence = 0;
/** Un e-mail que personne n'a pris, même dans une base qui a déjà servi. */
export function freshEmail(domain = TEST_EMAIL_DOMAIN): string {
  sequence += 1;
  return `player-${Date.now()}-${sequence}${domain}`;
}

/**
 * Ce que tout gardien de comptes doit faire, en base ou en mémoire. `open`
 * est appelé une fois par test ; `skip` saute la suite (pas de base).
 */
export function accountServiceContract(
  name: string,
  open: () => AccountService,
  skip = false,
): void {
  describe.skipIf(skip)(name, () => {
    const HASH = "scrypt$00$11";

    it("creates an account and finds it again by e-mail and by id", async () => {
      const accounts = open();
      const email = freshEmail();

      const created = await accounts.create({
        email,
        passwordHash: HASH,
        displayName: "Ada",
      });

      expect(created).toEqual({
        id: expect.any(String),
        email,
        displayName: "Ada",
      });
      expect(await accounts.findById(created!.id)).toEqual(created);
      expect(await accounts.findByEmail(email)).toEqual({
        ...created,
        passwordHash: HASH,
      });
    });

    it("never hands the password hash out with a public account", async () => {
      const accounts = open();
      const created = await accounts.create({
        email: freshEmail(),
        passwordHash: HASH,
        displayName: "Ada",
      });

      expect(created).not.toHaveProperty("passwordHash");
      expect(await accounts.findById(created!.id)).not.toHaveProperty(
        "passwordHash",
      );
    });

    it("gives each account its own id", async () => {
      const accounts = open();
      const account = { passwordHash: HASH, displayName: "Ada" };
      const first = await accounts.create({ ...account, email: freshEmail() });
      const second = await accounts.create({ ...account, email: freshEmail() });

      expect(first!.id).not.toBe(second!.id);
    });

    it("keeps one account per e-mail, whatever its case or the spaces around", async () => {
      const accounts = open();
      const email = freshEmail();
      const first = await accounts.create({
        email,
        passwordHash: HASH,
        displayName: "Ada",
      });

      expect(
        await accounts.create({
          email: `  ${email.toUpperCase()} `,
          passwordHash: "scrypt$22$33",
          displayName: "Eve",
        }),
      ).toBeNull();
      // Le premier compte est intact, et se retrouve sous l'autre écriture.
      expect(await accounts.findByEmail(` ${email.toUpperCase()}`)).toEqual({
        ...first,
        passwordHash: HASH,
      });
    });

    it("answers null for an account nobody has", async () => {
      const accounts = open();

      expect(await accounts.findByEmail(freshEmail())).toBeNull();
      expect(
        await accounts.findById("00000000-0000-4000-8000-000000000000"),
      ).toBeNull();
      // Ni une chaîne qui n'a pas la forme d'un identifiant.
      expect(await accounts.findById("not-an-id")).toBeNull();
      expect(await accounts.findById("")).toBeNull();
    });
  });
}
