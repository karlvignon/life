import js from "@eslint/js";
import prettier from "eslint-plugin-prettier/recommended";
import tseslint from "typescript-eslint";
import life from "./scripts/eslint-life-plugin.mjs";

// Les bases des attributs de cellule ne s'affectent qu'à un endroit.
const NO_ATTRIBUTE_ASSIGNMENT = {
  selector:
    ":matches(AssignmentExpression > MemberExpression.left, UpdateExpression > MemberExpression.argument)[property.name=/^(life|maximumLife|points)$/]",
  message:
    "Cell attributes are written by the replication (restoreCellAttributeBases in Attributes/main.ts), never by assignment.",
};

// Le moteur du serveur a son propre écrivain : `engine/attributes/writes.ts`.
const NO_ENGINE_ATTRIBUTE_ASSIGNMENT = {
  selector:
    ":matches(AssignmentExpression > MemberExpression.left, UpdateExpression > MemberExpression.argument)[property.name=/^(life|maximumLife|reproductionPoints)$/]",
  message:
    "Cell attributes change through an effect (applyEffect in engine/attributes/effects.ts), never by assignment.",
};

// L'écrivain du client ne sort pas d'Attributes.
const NO_ATTRIBUTE_WRITER_IMPORT = {
  selector: "ImportDeclaration[source.value=/AttributeWrites$/]",
  message:
    "The attribute writer is internal to Attributes: go through its replication port (Attributes/main.ts).",
};

/** Un motif de fichiers dans le dossier des features du jeu. */
const inFeatures = (pattern) => [`apps/game/code/${pattern}`];

export default tseslint.config(
  { ignores: ["dist"] },
  {
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      prettier,
    ],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
    },
    rules: {},
  },
  {
    // Frontières d'architecture (voir scripts/eslint-life-plugin.mjs).
    files: ["apps/**/*.ts"],
    plugins: { life },
    rules: {
      "life/pixi-only-in-views": "error",
      "life/feature-boundaries": [
        "error",
        {
          knownDeepImports: [],
        },
      ],
      "life/package-boundaries": [
        "error",
        {
          knownCrossPackageImports: [],
        },
      ],
      "life/server-layers": "error",
    },
  },
  {
    files: inFeatures("Core/ECS/**/*.ts"),
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "pixi.js",
              message: "Core/ECS must remain independent from PixiJS.",
            },
          ],
        },
      ],
    },
  },
  {
    // Le transport se change en un fichier : le reste parle à un Matchmaker.
    files: ["apps/game/code/**/*.ts"],
    ignores: ["apps/game/code/Lobby/Infrastructure/ColyseusMatchmaker.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@colyseus/*", "colyseus"],
              message:
                "Only Lobby/Infrastructure/ColyseusMatchmaker.ts knows the Colyseus SDK: go through the Matchmaker.",
            },
          ],
        },
      ],
    },
  },
  {
    // L'environnement du processus se lit à un seul endroit.
    files: ["apps/server/src/**/*.ts"],
    ignores: ["apps/server/src/ServerEnv.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        {
          name: "process",
          message: "Read the process environment through ServerEnv.ts.",
        },
      ],
    },
  },
  {
    // Lus aussi par le client (docs/ARCHITECTURE.md §3) : ni navigateur, ni
    // processus.
    files: [
      "apps/server/src/contracts/**/*.ts",
      "apps/server/src/content/**/*.ts",
    ],
    rules: {
      "no-restricted-globals": [
        "error",
        {
          name: "window",
          message: "Contracts and content run on the server too.",
        },
        {
          name: "document",
          message: "Contracts and content run on the server too.",
        },
        {
          name: "process",
          message: "Contracts and content run in the browser too.",
        },
      ],
    },
  },
  {
    // R8 : dans le moteur, le temps vient de `dtMs` et l'aléa de l'appelant.
    files: ["apps/server/src/engine/**/*.ts"],
    ignores: ["apps/server/src/engine/**/*.test.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        ...["Date", "performance", "setTimeout", "setInterval", "crypto"].map(
          (name) => ({
            name,
            message:
              "The engine takes time from dtMs and randomness from its caller (docs/ARCHITECTURE.md R8).",
          }),
        ),
        {
          name: "process",
          message: "Read the process environment through ServerEnv.ts.",
        },
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message:
            "The engine takes randomness from its caller (docs/ARCHITECTURE.md R8).",
        },
      ],
    },
  },
  {
    // Un seul point d'entrée pour changer un attribut de cellule : un effet.
    // C'est aussi le point d'accroche de leur réplication.
    files: [...inFeatures("**/*.ts"), "apps/server/src/**/*.ts"],
    ignores: [
      ...inFeatures("Attributes/**"),
      "apps/**/*.test.ts",
      // Le moteur du serveur a son propre écrivain, et sa projection recopie.
      "apps/server/src/engine/attributes/**",
      "apps/server/src/rooms/sync/**",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        NO_ATTRIBUTE_ASSIGNMENT,
        NO_ATTRIBUTE_WRITER_IMPORT,
      ],
    },
  },
  {
    // Dans le moteur du serveur, un seul fichier écrit les bases d'une
    // cellule et tient leurs invariants.
    files: ["apps/server/src/engine/**/*.ts"],
    ignores: [
      "apps/server/src/engine/attributes/writes.ts",
      "apps/server/src/engine/**/*.test.ts",
    ],
    rules: {
      "no-restricted-syntax": ["error", NO_ENGINE_ATTRIBUTE_ASSIGNMENT],
    },
  },
  {
    // Dans le moteur, un seul fichier écrit les bases et tient les invariants.
    files: inFeatures("Attributes/**/*.ts"),
    ignores: [
      ...inFeatures("Attributes/Utilities/AttributeWrites.ts"),
      ...inFeatures("**/*.test.ts"),
    ],
    rules: {
      "no-restricted-syntax": ["error", NO_ATTRIBUTE_ASSIGNMENT],
    },
  },
  {
    // Le moteur d'attributs ne connaît que Core : ce que les autres features
    // savent d'une cellule lui arrive par une ressource qu'elles fournissent.
    files: inFeatures("Attributes/**/*.ts"),
    ignores: inFeatures("**/*.test.ts"),
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "**/App/**",
                "**/Cards/**",
                "**/DevTools/**",
                "**/Map/**",
                "**/Objectives/**",
                "**/Plants/**",
                "**/Player/**",
                "**/Season/**",
                "**/Weather/**",
              ],
              message:
                "Attributes depends on Core only: other features plug in through its resources.",
            },
          ],
        },
      ],
    },
  },
  {
    files: inFeatures("**/Components/**/*.ts"),
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "**/Systems/**",
                "**/Rendering/**",
                "**/Infrastructure/**",
              ],
              message:
                "Components are data/domain state and cannot depend on systems, rendering, or infrastructure.",
            },
          ],
        },
      ],
    },
  },
);
