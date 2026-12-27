import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const appsRoot = join(repositoryRoot, "apps");
// Les sources des paquets : un cycle peut passer de l'un à l'autre.
const sourceRoot = appsRoot;
const sourceFiles = [
  "client/code",
  "game/code",
  "game-v2/code",
  "server/src",
  "shared",
]
  .map((root) => join(appsRoot, root))
  .filter((root) => existsSync(root))
  .flatMap(collectTypeScriptFiles)
  .filter((file) => !/\.test\.tsx?$/.test(file));
const sourceSet = new Set(sourceFiles);
const graph = new Map(
  sourceFiles.map((file) => [
    file,
    resolveImports(file).filter((target) => sourceSet.has(target)),
  ]),
);

const state = new Map();
const stack = [];
const stackIndex = new Map();
const cycles = new Map();

for (const file of sourceFiles) visit(file);

if (cycles.size > 0) {
  console.error("Import cycles detected:");
  for (const cycle of cycles.values()) {
    console.error(
      `  ${cycle.map((file) => relative(sourceRoot, file)).join(" -> ")}`,
    );
  }
  process.exitCode = 1;
}

function visit(file) {
  if (state.get(file) === "done") return;
  if (state.get(file) === "visiting") return;
  state.set(file, "visiting");
  stackIndex.set(file, stack.length);
  stack.push(file);

  for (const dependency of graph.get(file) ?? []) {
    if (state.get(dependency) === "visiting") {
      const cycle = [...stack.slice(stackIndex.get(dependency)), dependency];
      cycles.set(canonicalCycleKey(cycle), cycle);
    } else {
      visit(dependency);
    }
  }

  stack.pop();
  stackIndex.delete(file);
  state.set(file, "done");
}

function canonicalCycleKey(cycle) {
  const members = cycle.slice(0, -1).map((file) => relative(sourceRoot, file));
  const rotations = members.map((_, index) => [
    ...members.slice(index),
    ...members.slice(0, index),
  ]);
  return rotations.map((rotation) => rotation.join("|")).sort()[0];
}

function resolveImports(file) {
  const contents = readFileSync(file, "utf8");
  const imports =
    /\b(?:import|export)\s+(?:type\s+)?(?:[^"'`;]*?\s+from\s+)?["']([^"']+)["']/g;
  const resolved = [];
  for (const match of contents.matchAll(imports)) {
    const specifier = match[1];
    const base = specifier?.startsWith(".")
      ? resolve(dirname(file), specifier)
      : specifier?.startsWith("@/")
        ? join(appsRoot, specifier.slice(2))
        : null;
    if (base === null) continue;
    // `Foo.resource` a une extension sans être un fichier : on essaie les deux.
    const candidates = [
      ...(extname(base) ? [base] : []),
      `${base}.ts`,
      `${base}.tsx`,
      join(base, "index.ts"),
    ];
    const target = candidates.find((candidate) => existsSync(candidate));
    if (target) resolved.push(target);
  }
  return resolved;
}

function collectTypeScriptFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory).sort()) {
    if (entry === "node_modules") continue;
    const path = join(directory, entry);
    if (statSync(path).isDirectory())
      files.push(...collectTypeScriptFiles(path));
    else if (/\.tsx?$/.test(path)) files.push(path);
  }
  return files;
}
