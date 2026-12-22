import js from "@eslint/js";
import prettier from "eslint-plugin-prettier/recommended";
import tseslint from "typescript-eslint";
import life from "./scripts/eslint-life-plugin.mjs";

// Les bases des attributs de cellule ne s'affectent qu'à un endroit.
const NO_ATTRIBUTE_ASSIGNMENT = {
  selector:
    ":matches(AssignmentExpression > MemberExpression.left, UpdateExpression > MemberExpression.argument)[property.name=/^(life|maximumLife|points)$/]",
  message:
    "Cell attributes change through an effect (createEffectApplier in Attributes/main.ts), never by assignment.",
};

// Hors du moteur, tout passe par un effet : l'écrivain n'en sort pas.
const NO_ATTRIBUTE_WRITER_IMPORT = {
  selector: "ImportDeclaration[source.value=/AttributeWrites$/]",
  message:
    "The attribute writer is internal to Attributes: apply an effect through createEffectApplier (Attributes/main.ts).",
};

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
    // Frontières d'architecture du jeu (voir scripts/eslint-life-plugin.mjs).
    files: ["apps/game/code/**/*.ts"],
    plugins: { life },
    rules: {
      "life/pixi-only-in-views": "error",
      "life/feature-boundaries": [
        "error",
        {
          knownDeepImports: [],
        },
      ],
    },
  },
  {
    files: ["apps/game/code/Core/ECS/**/*.ts"],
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
    // Lu tel quel par le client et par le serveur : ni rendu, ni alias de
    // bundler, ni dépendance vers une application.
    files: ["apps/shared/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "pixi.js",
              message: "apps/shared must remain independent from PixiJS.",
            },
          ],
          patterns: [
            {
              group: ["@/*"],
              message:
                "apps/shared uses relative imports: the server has no @/ alias.",
            },
            {
              group: ["**/game/**", "**/server/**"],
              message: "apps/shared cannot depend on an application.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "window", message: "apps/shared runs outside the browser." },
        { name: "document", message: "apps/shared runs outside the browser." },
      ],
    },
  },
  {
    // Un seul point d'entrée pour changer un attribut de cellule : un effet.
    // C'est aussi le point d'accroche de leur réplication.
    files: ["apps/game/code/**/*.ts"],
    ignores: ["apps/game/code/Attributes/**", "apps/game/code/**/*.test.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        NO_ATTRIBUTE_ASSIGNMENT,
        NO_ATTRIBUTE_WRITER_IMPORT,
      ],
    },
  },
  {
    // Dans le moteur, un seul fichier écrit les bases et tient les invariants.
    files: ["apps/game/code/Attributes/**/*.ts"],
    ignores: [
      "apps/game/code/Attributes/Utilities/AttributeWrites.ts",
      "apps/game/code/**/*.test.ts",
    ],
    rules: {
      "no-restricted-syntax": ["error", NO_ATTRIBUTE_ASSIGNMENT],
    },
  },
  {
    // Le moteur d'attributs ne connaît que Core : ce que les autres features
    // savent d'une cellule lui arrive par une ressource qu'elles fournissent.
    files: ["apps/game/code/Attributes/**/*.ts"],
    ignores: ["apps/game/code/**/*.test.ts"],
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
    files: ["apps/game/code/**/Components/**/*.ts"],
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
