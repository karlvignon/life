import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const appsRoot = resolve(repositoryRoot, "apps");

/**
 * Les paquets du dépôt et, pour chacun, le dossier de ses sources : les
 * features du jeu, les couches du serveur.
 */
const PACKAGES = {
  game: { root: "game", features: "game/code" },
  server: { root: "server", features: "server/src" },
  tests: { root: "tests", features: null },
};

/** Ce qu'un paquet a le droit d'importer. `tests` voit tout. */
const ALLOWED_PACKAGES = {
  server: ["server"],
  game: ["game"],
  tests: ["tests", "game", "server"],
};

/**
 * Couches du serveur (docs/ARCHITECTURE.md §3). Ce ne sont pas des features :
 * leurs frontières sont celles de `life/server-layers`.
 */
const SERVER_LAYERS = [
  "contracts",
  "content",
  "schema",
  "engine",
  "rooms",
  "services",
  "http",
];

/**
 * Ce que le serveur publie au jeu : ses contrats et son contenu
 * (« partageables avec le client »), et le type de son état.
 */
const SERVER_EXPORTS = {
  game: [
    "server/src/contracts/",
    "server/src/content/",
    "server/src/schema/",
  ],
};

/**
 * Ce qu'une couche du serveur peut importer dans `apps/` (docs/ARCHITECTURE.md
 * §6). `rooms` voit tout. `http` n'est pas dans le document : elle sert les
 * comptes hors partie, entre les contrats et les services.
 */
const LAYER_IMPORTS = {
  contracts: ["contracts"],
  content: ["content"],
  schema: ["schema"],
  engine: ["engine", "content", "contracts"],
  services: ["services", "content", "contracts"],
  http: ["http", "services", "content", "contracts"],
};

/** Paquets npm qu'une couche peut charger ; absente : aucune restriction. */
const LAYER_PACKAGES = {
  contracts: ["zod"],
  content: ["zod"],
  schema: ["@colyseus/schema"],
  engine: [],
};

/**
 * Situe un fichier : son paquet, son chemin dans `apps/`, et son chemin
 * dans le dossier des features de ce paquet (`null` s'il est ailleurs).
 */
function locate(absolute) {
  const inApps = relative(appsRoot, absolute).split(sep).join("/");
  if (inApps.startsWith("..")) return null;
  const name = inApps.slice(0, inApps.indexOf("/"));
  const pkg = PACKAGES[name];
  if (!pkg) return null;
  const prefix = pkg.features === null ? null : `${pkg.features}/`;
  const inSource =
    prefix !== null && inApps.startsWith(prefix)
      ? inApps.slice(prefix.length)
      : null;
  const layer =
    name === "server" && inSource !== null
      ? (SERVER_LAYERS.find((entry) => inSource.startsWith(`${entry}/`)) ??
        null)
      : null;
  // Une couche du serveur n'est pas une feature.
  const inFeatures = layer === null ? inSource : null;
  return { package: name, inApps, inFeatures, inSource, layer };
}

/** Feature d'un chemin relatif au dossier des features, `null` à sa racine. */
function featureOf(inFeatures) {
  if (inFeatures === null || !inFeatures.includes("/")) return null;
  return inFeatures.slice(0, inFeatures.indexOf("/"));
}

/** Fichier visé par un import relatif ou par l'alias `@/` ; `null` sinon. */
function resolveImport(filename, source) {
  if (typeof source !== "string") return null;
  if (source.startsWith(".")) return resolve(dirname(filename), source);
  if (source.startsWith("@/")) return resolve(appsRoot, source.slice(2));
  return null;
}

function isTestFile(path) {
  return /\.test\.ts$/.test(path) || path.includes("/Testing/");
}

function importVisitors(check) {
  return {
    ImportDeclaration: check,
    ExportNamedDeclaration: check,
    ExportAllDeclaration: check,
  };
}

/**
 * Frontière entre features du jeu (docs/ECS/03 §4 « Public / Private ») :
 * d'une feature à l'autre, seuls `main` (état et entrées) et `view`
 * (affichage) sont importables. Core est le noyau commun : tout y est
 * public, et il n'importe aucune feature.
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
    const file = locate(context.filename);
    if (file === null || file.package === "tests") return {};
    const from = featureOf(file.inFeatures);
    if (from === null || isTestFile(file.inFeatures)) return {};
    const known = new Set(context.options[0]?.knownDeepImports ?? []);

    return importVisitors((node) => {
      const absolute = resolveImport(context.filename, node.source?.value);
      const target = absolute && locate(absolute);
      if (!target) return;
      const to = featureOf(target.inFeatures);
      if (to === null || to === from || to === "Core") return;
      if (from === "Core") {
        context.report({ node, messageId: "core", data: { to } });
        return;
      }
      if (/^[^/]+\/(main|view)$/.test(target.inFeatures)) return;
      if (known.has(`${from}->${to}`)) return;
      context.report({
        node,
        messageId: "deep",
        data: { from, to, target: target.inFeatures },
      });
    });
  },
};

/**
 * Sens des imports entre paquets : `server` ne lit que lui-même ; `game` ne
 * lit du serveur que ce qu'il publie (`SERVER_EXPORTS`) ; `tests` lit tout.
 * Le serveur ne reçoit ainsi aucun code d'affichage, et le navigateur aucune
 * règle de jeu.
 */
const packageBoundaries = {
  meta: {
    type: "problem",
    schema: [
      {
        type: "object",
        properties: {
          // Fichiers (ou dossiers, terminés par « / ») encore autorisés à
          // franchir la frontière, à vider lot par lot.
          knownCrossPackageImports: {
            type: "array",
            items: { type: "string" },
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      cross:
        "apps/{{from}} cannot import apps/{{to}} ('{{target}}'): the server only publishes its contracts, content and state schema.",
    },
  },
  create(context) {
    const file = locate(context.filename);
    if (file === null) return {};
    const allowed = ALLOWED_PACKAGES[file.package];
    const known = context.options[0]?.knownCrossPackageImports ?? [];
    const path = `apps/${file.inApps}`;
    const exempt = known.some((entry) =>
      entry.endsWith("/") ? path.startsWith(entry) : path === entry,
    );
    if (exempt) return {};

    const published = SERVER_EXPORTS[file.package] ?? [];

    return importVisitors((node) => {
      const absolute = resolveImport(context.filename, node.source?.value);
      const target = absolute && locate(absolute);
      if (!target || allowed.includes(target.package)) return;
      if (published.some((entry) => target.inApps.startsWith(entry))) return;
      context.report({
        node,
        messageId: "cross",
        data: {
          from: file.package,
          to: target.package,
          target: target.inApps,
        },
      });
    });
  },
};

/**
 * Dépendances entre couches du serveur (docs/ARCHITECTURE.md §6) : le moteur
 * ignore Colyseus et la base, les contrats et le contenu ne dépendent de
 * rien, les services ne connaissent ni le moteur ni la room. Les tests sont
 * libres : ils comparent, montent et simulent ce qu'ils veulent.
 */
const serverLayers = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      layer:
        "{{from}}/ cannot import '{{target}}': it may only read {{allowed}} (docs/ARCHITECTURE.md §6).",
      typeOnly:
        "engine/ only reads the types of contracts/: use `import type` for '{{target}}'.",
      package:
        "{{from}}/ cannot load the '{{name}}' package (docs/ARCHITECTURE.md §6).",
    },
  },
  create(context) {
    const file = locate(context.filename);
    if (file === null || file.layer === null) return {};
    if (isTestFile(file.inApps)) return {};
    const from = file.layer;
    const layers = LAYER_IMPORTS[from];
    const packages = LAYER_PACKAGES[from];
    if (layers === undefined && packages === undefined) return {};

    return importVisitors((node) => {
      const source = node.source?.value;
      if (typeof source !== "string") return;
      const absolute = resolveImport(context.filename, source);
      if (absolute === null) {
        // `node:` et les paquets npm.
        if (packages === undefined) return;
        const name = source.startsWith("@")
          ? source.split("/").slice(0, 2).join("/")
          : source.split("/")[0];
        if (packages.includes(name)) return;
        context.report({ node, messageId: "package", data: { from, name } });
        return;
      }
      if (layers === undefined) return;
      const target = locate(absolute);
      if (!target) return;
      if (target.layer === null || !layers.includes(target.layer)) {
        context.report({
          node,
          messageId: "layer",
          data: {
            from,
            target: target.inApps,
            allowed: layers.map((layer) => `${layer}/`).join(", "),
          },
        });
        return;
      }
      if (from === "engine" && target.layer === "contracts") {
        const typeOnly =
          node.importKind === "type" ||
          node.exportKind === "type" ||
          (node.specifiers?.length > 0 &&
            node.specifiers.every(
              (specifier) =>
                specifier.importKind === "type" ||
                specifier.exportKind === "type",
            ));
        if (!typeOnly) {
          context.report({
            node,
            messageId: "typeOnly",
            data: { target: target.inApps },
          });
        }
      }
    });
  },
};

/**
 * PixiJS ne se charge que du côté affichage (docs/ECS/02 §8), donc dans
 * `apps/game` seulement, et là dans les seuls fichiers de rendu : le client
 * tourne sans renderer dans les tests.
 */
const pixiOnlyInViews = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      pixi: "pixi.js is only importable from Rendering/, view.ts, a *View.resource.ts, a *Render.system.ts or the browser entry points: the simulation runs without a renderer.",
      outside: "pixi.js is only importable from apps/game.",
    },
  },
  create(context) {
    const located = locate(context.filename);
    if (located === null) return {};
    const reportPixi = (messageId) => ({
      ImportDeclaration(node) {
        if (node.source.value === "pixi.js") {
          context.report({ node, messageId });
        }
      },
    });
    // Les tests de boucle complète montent aussi l'affichage du jeu.
    if (located.package === "tests") return {};
    if (located.package !== "game") return reportPixi("outside");
    const file = located.inFeatures;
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
    return reportPixi("pixi");
  },
};

export default {
  rules: {
    "feature-boundaries": featureBoundaries,
    "package-boundaries": packageBoundaries,
    "pixi-only-in-views": pixiOnlyInViews,
    "server-layers": serverLayers,
  },
};
