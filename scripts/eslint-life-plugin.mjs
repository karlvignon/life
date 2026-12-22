import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const gameRoot = resolve(repositoryRoot, "apps/game/code");

/** Chemin d'un fichier ou d'un import, relatif à `apps/game/code`. */
function gamePath(absolute) {
  const path = relative(gameRoot, absolute).split(sep).join("/");
  return path.startsWith("..") ? null : path;
}

function isTestFile(path) {
  return /\.test\.ts$/.test(path) || path.includes("/Testing/");
}

/**
 * Frontière entre features (docs/ECS/03 §4 « Public / Private ») : d'une
 * feature à l'autre, seuls `main` (simulation) et `view` (affichage) sont
 * importables. Core est le noyau partagé : tout y est public, et il n'importe
 * aucune feature.
 */
const featureBoundaries = {
  meta: {
    type: "problem",
    schema: [
      {
        type: "object",
        properties: {
          // Paires « Feature->Feature » encore tolérées, à vider lot par lot.
          knownDeepImports: { type: "array", items: { type: "string" } },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      deep: "{{from}} reaches into {{to}}: import {{to}}/main (or {{to}}/view) instead of '{{target}}'.",
      core: "Core is the shared kernel and cannot import the {{to}} feature.",
    },
  },
  create(context) {
    const file = gamePath(context.filename);
    if (file === null || !file.includes("/") || isTestFile(file)) return {};
    const from = file.slice(0, file.indexOf("/"));
    const known = new Set(context.options[0]?.knownDeepImports ?? []);

    function check(node) {
      const source = node.source?.value;
      if (typeof source !== "string" || !source.startsWith(".")) return;
      const target = gamePath(resolve(dirname(context.filename), source));
      if (target === null || !target.includes("/")) return;
      const to = target.slice(0, target.indexOf("/"));
      if (to === from || to === "Core") return;
      if (from === "Core") {
        context.report({ node, messageId: "core", data: { to } });
        return;
      }
      if (target === `${to}/main` || target === `${to}/view`) return;
      if (known.has(`${from}->${to}`)) return;
      context.report({ node, messageId: "deep", data: { from, to, target } });
    }

    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
    };
  },
};

/**
 * PixiJS ne se charge que du côté affichage (docs/ECS/02 §8) : la simulation
 * doit tourner sans renderer, en test comme sur un serveur.
 */
const pixiOnlyInViews = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      pixi: "pixi.js is only importable from Rendering/, view.ts, a *View.resource.ts, a *Render.system.ts or the browser entry points: the simulation runs without a renderer.",
    },
  },
  create(context) {
    const file = gamePath(context.filename);
    if (file === null || isTestFile(file)) return {};
    const allowed =
      file.includes("/Rendering/") ||
      /(^|\/)view\.ts$/.test(file) ||
      /View\.resource\.ts$/.test(file) ||
      /Render\.system\.ts$/.test(file) ||
      file.startsWith("Core/Infrastructure/") ||
      file === "App/Game.ts" ||
      file === "App/registerGamePresentation.ts" ||
      file === "game.ts";
    if (allowed) return {};
    return {
      ImportDeclaration(node) {
        if (node.source.value === "pixi.js") {
          context.report({ node, messageId: "pixi" });
        }
      },
    };
  },
};

export default {
  rules: {
    "feature-boundaries": featureBoundaries,
    "pixi-only-in-views": pixiOnlyInViews,
  },
};
