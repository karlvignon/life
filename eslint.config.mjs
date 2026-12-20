import js from "@eslint/js";
import prettier from "eslint-plugin-prettier/recommended";
import tseslint from "typescript-eslint";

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
