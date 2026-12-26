import { describe, expect, it } from "vitest";
import {
  DEFAULT_PORT,
  DEV_DATABASE_URL,
  DEV_JWT_SECRET,
  LOOPBACK_HOST,
  MINIMUM_JWT_SECRET_LENGTH,
  readServerEnv,
  readTestDatabaseUrl,
} from "./ServerEnv";

/** Ce qu'un serveur qui n'est pas de développement doit recevoir. */
const DEPLOYED = {
  DATABASE_URL: "postgres://user:secret@db.example/life",
  JWT_SECRET: "s".repeat(MINIMUM_JWT_SECRET_LENGTH),
};

describe("readServerEnv", () => {
  it("listens on the loopback interface only, by default", () => {
    expect(readServerEnv(DEPLOYED)).toEqual({
      port: DEFAULT_PORT,
      host: LOOPBACK_HOST,
      dev: false,
      databaseUrl: DEPLOYED.DATABASE_URL,
      jwtSecret: DEPLOYED.JWT_SECRET,
    });
  });

  it("reads the port, the interface and the dev flag", () => {
    expect(
      readServerEnv({ PORT: "3000", LIFE_HOST: "0.0.0.0", LIFE_DEV: "1" }),
    ).toMatchObject({ port: 3000, host: "0.0.0.0", dev: true });
  });

  it("falls back to the defaults when a setting is blank", () => {
    expect(
      readServerEnv({ ...DEPLOYED, PORT: " ", LIFE_HOST: "  " }),
    ).toMatchObject({ port: DEFAULT_PORT, host: LOOPBACK_HOST });
  });

  it.each(["0", "true", "yes", ""])(
    "is a dev server only for LIFE_DEV=1, not %j",
    (value) => {
      expect(readServerEnv({ ...DEPLOYED, LIFE_DEV: value }).dev).toBe(false);
    },
  );

  it.each(["abc", "-1", "70000", "25.5"])("rejects the port %j", (port) => {
    expect(() => readServerEnv({ ...DEPLOYED, PORT: port })).toThrow(
      RangeError,
    );
  });

  it("gives a dev server the local database and a known secret", () => {
    expect(readServerEnv({ LIFE_DEV: "1" })).toMatchObject({
      databaseUrl: DEV_DATABASE_URL,
      jwtSecret: DEV_JWT_SECRET,
    });
  });

  it("lets a dev server use another database and secret", () => {
    expect(readServerEnv({ ...DEPLOYED, LIFE_DEV: "1" })).toMatchObject({
      databaseUrl: DEPLOYED.DATABASE_URL,
      jwtSecret: DEPLOYED.JWT_SECRET,
    });
  });

  it.each(["DATABASE_URL", "JWT_SECRET"] as const)(
    "does not start without %s outside a dev server",
    (name) => {
      expect(() => readServerEnv({ ...DEPLOYED, [name]: " " })).toThrow(name);
    },
  );

  it("refuses a secret short enough to be guessed outside a dev server", () => {
    const short = "s".repeat(MINIMUM_JWT_SECRET_LENGTH - 1);
    expect(() => readServerEnv({ ...DEPLOYED, JWT_SECRET: short })).toThrow(
      RangeError,
    );
    // Le secret de développement n'a pas à tenir cette longueur.
    expect(readServerEnv({ LIFE_DEV: "1", JWT_SECRET: short }).jwtSecret).toBe(
      short,
    );
  });
});

describe("readTestDatabaseUrl", () => {
  it("names the database of DATABASE_URL, or none", () => {
    expect(readTestDatabaseUrl(DEPLOYED)).toBe(DEPLOYED.DATABASE_URL);
    expect(readTestDatabaseUrl({})).toBeNull();
    expect(readTestDatabaseUrl({ DATABASE_URL: "  " })).toBeNull();
  });
});
