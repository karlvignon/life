import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const appsRoot = resolve(repositoryRoot, "apps");

/**
 * Les paquets du dépôt et, pour chacun, le dossier de ses sources : les
 * features du client (`client` : tout ce qui tourne sans affichage ; `game` :
 * leur affichage Pixi ; `game-v2` : leur affichage Three.js et React), les
 * couches du serveur, et celles que le serveur et le client lisent tous les
 * deux (`shared`).
 */
const PACKAGES = {
  client: { root: "client", features: "client/code" },
  game: { root: "game", features: "game/code" },
  "game-v2": { root: "game-v2", features: "game-v2/code" },
  server: { root: "server", features: "server/src" },
  shared: { root: "shared", features: "shared" },
  tests: { root: "tests", features: null },
};

/**
 * Ce qu'un paquet a le droit d'importer. `shared` ne lit que lui-même, le
 * serveur et le client le lisent sans se lire l'un l'autre, un affichage
 * (`game`, `game-v2`) lit le client qu'il dessine et jamais l'autre
 * affichage, `tests` voit tout.
 */
const ALLOWED_PACKAGES = {
  shared: ["shared"],
  server: ["server", "shared"],
  client: ["client", "shared"],
  game: ["game", "client", "shared"],
  "game-v2": ["game-v2", "client", "shared"],
  tests: ["tests", "game", "game-v2", "client", "server", "shared"],
};

/**
 * Dossiers d'un paquet que toutes ses features lisent librement, et qui n'en
 * importent aucune : le noyau (`Core`) et, dans `game-v2`, les primitives
 * d'interface (`ui`).
 */
const PUBLIC_FEATURES = ["Core", "ui"];

/**
 * Couches de l'architecture (docs/ARCHITECTURE.md §3), par paquet : contrats,
 * contenu et Schema sont dans `shared`, le reste dans le serveur. Ce ne sont
 * pas des features : leurs frontières sont celles de `life/server-layers`.
 */
const PACKAGE_LAYERS = {
  shared: ["contracts", "content", "schema"],
  server: ["engine", "rooms", "services", "http"],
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
    inSource !== null
      ? ((PACKAGE_LAYERS[name] ?? []).find((entry) =>
          inSource.startsWith(`${entry}/`),
        ) ?? null)
      : null;
  // Une couche n'est pas une feature.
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
  return /\.test\.tsx?$/.test(path) || path.includes("/Testing/");
}

function importVisitors(check) {
  return {
    ImportDeclaration: check,
    ExportNamedDeclaration: check,
    ExportAllDeclaration: check,
  };
}

/**
 * Frontière entre features du client (docs/ECS/03 §4 « Public / Private ») :
 * d'une feature à l'autre, seuls `main` (état et entrées) et `view`
 * (affichage) sont importables. Core est le noyau commun : tout y est
 * public, et il n'importe aucune feature.
 *
 * Une feature porte le même nom dans le paquet du client et dans celui de
 * son affichage (`client/code/Map`, `game/code/Map`) : c'est la même, et sa
 * vue lit ses fichiers internes.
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
      core: "{{from}} is shared by every feature and cannot import the {{to}} feature.",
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
      if (to === null || to === from || PUBLIC_FEATURES.includes(to)) return;
      if (PUBLIC_FEATURES.includes(from)) {
        context.report({ node, messageId: "core", data: { from, to } });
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
 * Sens des imports entre paquets : `shared` ne lit que lui-même ; `server` et
 * `client` lisent `shared`, jamais l'un l'autre ; `game` lit `client` et
 * `shared` ; `tests` lit tout. Le serveur ne reçoit ainsi aucun code
 * d'affichage, le navigateur aucune règle de jeu, et le client aucun
 * renderer.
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
        "apps/{{from}} cannot import apps/{{to}} ('{{target}}'): what the server and the client both read lives in apps/shared, and what every display reads lives in apps/client.",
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

    return importVisitors((node) => {
      const absolute = resolveImport(context.filename, node.source?.value);
      const target = absolute && locate(absolute);
      if (!target || allowed.includes(target.package)) return;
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
 * Dépendances entre couches (docs/ARCHITECTURE.md §6) : le moteur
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
 * (`apps/client`) tourne sans renderer, dans les tests comme sous un autre
 * affichage.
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

/** Paquet npm d'un import (`three/addons/x` → `three`), `null` pour un chemin. */
function packageNameOf(source) {
  if (typeof source !== "string") return null;
  if (source.startsWith(".") || source.startsWith("@/")) return null;
  return source.startsWith("@")
    ? source.split("/").slice(0, 2).join("/")
    : source.split("/")[0];
}

/**
 * Three.js ne se charge que du côté affichage (docs/ECS/02 §8), donc dans
 * `apps/game-v2` seulement, et là dans les seuls fichiers de rendu : la scène
 * est écrite par des systèmes de phase `Render`, jamais par un composant.
 */
const threeOnlyInViews = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      three:
        "three is only importable from Rendering/, view.ts, a *View.resource.ts, a *Render.system.ts, Core/Infrastructure/ or App/Game.ts: components read view stores, and the client runs without a renderer.",
      outside: "three is only importable from apps/game-v2.",
    },
  },
  create(context) {
    const located = locate(context.filename);
    if (located === null) return {};
    const report = (messageId) => ({
      ImportDeclaration(node) {
        if (packageNameOf(node.source.value) === "three") {
          context.report({ node, messageId });
        }
      },
    });
    if (located.package === "tests") return {};
    if (located.package !== "game-v2") return report("outside");
    const file = located.inFeatures;
    if (file === null || isTestFile(file)) return {};
    const allowed =
      !/\.tsx$/.test(file) &&
      (file.includes("/Rendering/") ||
        /(^|\/)view\.ts$/.test(file) ||
        /View\.resource\.ts$/.test(file) ||
        /Render\.system\.ts$/.test(file) ||
        file.startsWith("Core/Infrastructure/") ||
        file === "App/Game.ts" ||
        file === "App/registerGamePresentation.ts");
    if (allowed) return {};
    return report("three");
  },
};

/** Paquets de l'interface React de `game-v2`. */
const REACT_PACKAGES = [
  "react",
  "react-dom",
  "react-i18next",
  "react-hook-form",
  "@hookform/resolvers",
  "@base-ui/react",
  "lucide-react",
  "motion",
];

/**
 * React ne se charge que dans l'interface de `apps/game-v2` : composants
 * (`.tsx`), hooks (`hooks/`) et primitives (`ui/`). Un système, une ressource
 * ou un renderer n'en dépendent jamais : ils publient un modèle de vue, que
 * les composants lisent.
 */
const reactOnlyInComponents = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      react:
        "'{{name}}' is only importable from a component (.tsx), a hooks/ file or ui/: systems and renderers publish a view model instead.",
      outside: "'{{name}}' is only importable from apps/game-v2.",
    },
  },
  create(context) {
    const located = locate(context.filename);
    if (located === null) return {};
    const report = (messageId) => ({
      ImportDeclaration(node) {
        const name = packageNameOf(node.source.value);
        if (REACT_PACKAGES.includes(name)) {
          context.report({ node, messageId, data: { name } });
        }
      },
    });
    if (located.package === "tests") return {};
    if (located.package !== "game-v2") return report("outside");
    const file = located.inFeatures;
    if (file === null) return {};
    const allowed =
      /\.tsx$/.test(file) || file.includes("/hooks/") || file.startsWith("ui/");
    if (allowed) return {};
    return report("react");
  },
};

export default {
  rules: {
    "feature-boundaries": featureBoundaries,
    "package-boundaries": packageBoundaries,
    "pixi-only-in-views": pixiOnlyInViews,
    "react-only-in-components": reactOnlyInComponents,
    "server-layers": serverLayers,
    "three-only-in-views": threeOnlyInViews,
  },
};
