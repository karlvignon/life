import { IcosahedronGeometry, Vector3, type BufferGeometry } from "three";
import {
  clamp01,
  fitToBox,
  geometryOf,
  lerp,
  plantStageOf,
  plantTwistOf,
  plantVariantOf,
  pushTriangle as triangle,
  randomOf,
  scramble,
  smooth,
  UP,
  type PlantTwist,
} from "./PlantGeometry";

/**
 * Des arbres dessinés par le code, sans fichier : la recette de
 * `blender/arbre/build_tree.py`, allégée. Un tronc qui se tord en montant,
 * trois branches, neuf touffes de feuillage de trois teintes ; jeune, une
 * tige et ses premières feuilles. De la géométrie seule : la scène la pose,
 * la teinte et la met à sa taille.
 *
 * Une graine et une pousse donnent toujours le même arbre. La carte n'en
 * dessine que `TREE_VARIANT_COUNT`, chacun à `TREE_STAGE_COUNT` stades de sa
 * pousse ; chaque case prend le sien d'après son index, tourné et grandi à
 * sa façon (`treeVariantOf`, `treeTwistOf`), au stade de sa pousse
 * (`treeStageOf`).
 *
 * La recette compte en mètres de Blender, la hauteur sur z ; la géométrie
 * rendue a la hauteur sur y, et vaut 1 de haut.
 */

/** Nombre d'arbres différents sur une carte. */
export const TREE_VARIANT_COUNT = 4;
/** Nombre de stades dessinés, de la pousse qui sort à l'arbre adulte. */
export const TREE_STAGE_COUNT = 9;
/** Triangles qu'un arbre ne dépasse pas, tronc et feuillage ensemble. */
export const TREE_TRIANGLE_BUDGET = 320;
/**
 * Demi-largeur que l'arbre ne dépasse pas, sa hauteur valant 1 : il tient
 * dans une boîte posée sur la hauteur 0, centrée sur son pied.
 */
export const TREE_HALF_SPREAD = 0.4;
/** Pousses entre lesquelles l'écorce passe du vert tendre à sa couleur. */
const BARK_FROM_GROWTH = 0.12;
const BARK_UNTIL_GROWTH = 0.5;

const TRUNK_RINGS = 7;
const TRUNK_SIDES = 5;
const BRANCH_RINGS = 3;
const BRANCH_SIDES = 4;
/** En deçà, une partie de l'arbre n'est pas encore sortie : rien à dessiner. */
const SPROUTED = 0.02;

/** Teinte d'une touffe, rapportée à la couleur du feuillage. */
const LEAF_LIGHT = 1.1;
const LEAF_MID = 0.92;
const LEAF_DARK = 0.7;
/** Teinte des feuilles de la jeune pousse. */
const LEAF_SPROUT = 1.1;

/** Le tronc et les branches d'un côté, le feuillage de l'autre. */
export interface TreeGeometry {
  readonly trunk: BufferGeometry;
  /** Porte la teinte de chaque touffe (`color`), autour de 1. */
  readonly foliage: BufferGeometry;
}

/** Ce qui distingue l'arbre d'une case de son voisin de même variante. */
export type TreeTwist = PlantTwist;

/** Les arbres d'une carte : chaque variante, à chacun de ses stades. */
export function createTreeVariants(): ReadonlyArray<
  ReadonlyArray<TreeGeometry>
> {
  return Array.from({ length: TREE_VARIANT_COUNT }, (_, variant) =>
    Array.from({ length: TREE_STAGE_COUNT }, (_, stage) =>
      generateTree(variant + 1, stage / (TREE_STAGE_COUNT - 1)),
    ),
  );
}

/** La variante de l'arbre de cette case. */
export function treeVariantOf(cellIndex: number): number {
  return plantVariantOf(cellIndex, TREE_VARIANT_COUNT);
}

/** Le stade dessiné d'un arbre à cette pousse, entre 0 et 1. */
export function treeStageOf(growthRatio: number): number {
  return plantStageOf(growthRatio, TREE_STAGE_COUNT);
}

/**
 * Part de sa couleur d'écorce qu'a le tronc à cette pousse : 0 pour la tige
 * verte d'une jeune pousse, 1 une fois le bois fait.
 */
export function treeBarkAge(growthRatio: number): number {
  return clamp01(
    (growthRatio - BARK_FROM_GROWTH) / (BARK_UNTIL_GROWTH - BARK_FROM_GROWTH),
  );
}

/** Le tour et la taille de l'arbre de cette case. */
export function treeTwistOf(cellIndex: number): TreeTwist {
  return plantTwistOf(cellIndex);
}

/**
 * L'arbre de cette graine, à cette pousse (0 : il sort de terre, 1 : il est
 * adulte) : haut de 1, son pied sur la hauteur 0.
 */
export function generateTree(seed: number, growth = 1): TreeGeometry {
  const recipe = recipeOf(seed);
  const g = clamp01(growth);
  const trunk: number[] = [];
  const foliage: number[] = [];
  const shades: number[] = [];

  // Le tronc.
  const rings = Array.from(
    { length: TRUNK_RINGS },
    (_, ring) => ring / (TRUNK_RINGS - 1),
  );
  tube(
    trunk,
    rings.map((t) => trunkPoint(recipe, t, g)),
    rings.map((t) => trunkRadius(t, g)),
    TRUNK_SIDES,
    rings.map((t) => 1.15 * Math.PI * g * t),
  );
  const top = trunkPoint(recipe, 1, g);

  // Les branches : elles sortent l'une après l'autre.
  const anchors: Vector3[] = [];
  recipe.branches.forEach((branch) => {
    const { points, radii, grown } = branchOf(recipe, branch, g);
    anchors.push(points[points.length - 1]!);
    if (grown <= SPROUTED) return;
    const twists = points.map((_, ring) => 0.5 * grown * ring);
    tube(trunk, points, radii, BRANCH_SIDES, twists);
  });

  // Le feuillage : des touffes à la cime et au bout des branches.
  recipe.tufts.forEach((tuft, index) => {
    const grown = smooth(tuft.start, Math.min(1, tuft.start + 0.42), g);
    if (grown <= SPROUTED) return;
    const origin = tuft.anchor === "top" ? top : anchors[tuft.anchor]!;
    const center = origin.clone().addScaledVector(tuft.offset, grown);
    const spin = tuft.spin + 1.2 * (1 - grown);
    const bumps = randomOf(scramble(seed * 31 + index));
    const before = foliage.length;
    tuftAt(foliage, center, tuft.radius * grown, spin, bumps);
    shade(shades, (foliage.length - before) / 3, tuft.shade);
  });

  // Les deux premières feuilles de la pousse, à la cime.
  const firstLeaves =
    0.085 * lerp(1, 1.7, smooth(0, 0.16, g)) * (1 - smooth(0.22, 0.42, g));
  if (firstLeaves > SPROUTED / 10) {
    for (const side of [0, 1]) {
      const azimuth = 0.9 + Math.PI * side + 2 * g;
      const before = foliage.length;
      leaf(foliage, top, azimuth, 0.45, firstLeaves);
      shade(shades, (foliage.length - before) / 3, LEAF_SPROUT);
    }
  }

  // Les petites feuilles de jeunesse, le long de la tige.
  const youth = smooth(0.06, 0.24, g) * (1 - smooth(0.34, 0.56, g));
  if (youth > SPROUTED) {
    for (const [along, azimuthAtFoot, size] of STEM_LEAVES) {
      const azimuth = azimuthAtFoot + trunkTurn(g) * along;
      const origin = trunkPoint(recipe, along, g).add(
        new Vector3(Math.cos(azimuth), Math.sin(azimuth), 0).multiplyScalar(
          trunkRadius(along, g) * 0.6,
        ),
      );
      const before = foliage.length;
      leaf(foliage, origin, azimuth, 0.5, size * youth);
      shade(shades, (foliage.length - before) / 3, LEAF_SPROUT);
    }
  }

  fitToBox([trunk, foliage], TREE_HALF_SPREAD);
  return {
    trunk: geometryOf(trunk),
    foliage: geometryOf(foliage, shades),
  };
}

// ---------------------------------------------------------------- la recette

interface Branch {
  /** Sa place sur le tronc, du pied (0) à la cime (1). */
  readonly along: number;
  readonly azimuth: number;
  /** La pousse à laquelle elle sort. */
  readonly start: number;
  /** Sa longueur d'adulte. */
  readonly length: number;
  /** Le côté vers lequel elle se cambre : 1 ou -1. */
  readonly bend: number;
}

interface Tuft {
  /** Ce qui la porte : la cime, ou le bout de la branche de ce rang. */
  readonly anchor: "top" | number;
  readonly offset: Vector3;
  readonly radius: number;
  readonly start: number;
  readonly shade: number;
  readonly spin: number;
}

/** Ce qui fait un arbre : ce que sa graine change à la recette. */
interface Recipe {
  /** Ampleur du balancement du tronc, autour de 1. */
  readonly sway: number;
  /** Le côté vers lequel le tronc part. */
  readonly heading: number;
  readonly branches: ReadonlyArray<Branch>;
  readonly tufts: ReadonlyArray<Tuft>;
}

/** (place sur le tronc, azimut, début de pousse, longueur d'adulte). */
const BRANCHES = [
  [0.52, 0.5, 0.28, 1.3],
  [0.66, 0.5 + 2.4, 0.36, 1.12],
  [0.8, 0.5 + 4.8, 0.45, 0.92],
] as const;

/** (ancre, décalage, rayon, début de pousse, teinte). */
const TUFTS = [
  ["top", [0, 0, 0.5], 1.08, 0.3, LEAF_MID],
  ["top", [0.78, 0.3, 0.05], 0.64, 0.46, LEAF_LIGHT],
  ["top", [-0.62, -0.52, 0.18], 0.6, 0.52, LEAF_DARK],
  ["top", [-0.18, 0.62, 0.82], 0.52, 0.58, LEAF_LIGHT],
  [0, [0, 0, 0.18], 0.74, 0.42, LEAF_DARK],
  [0, [0.36, -0.3, 0.44], 0.44, 0.6, LEAF_MID],
  [1, [0, 0, 0.18], 0.68, 0.5, LEAF_MID],
  [1, [-0.3, 0.32, 0.4], 0.42, 0.64, LEAF_LIGHT],
  [2, [0, 0, 0.16], 0.58, 0.58, LEAF_LIGHT],
] as const;

/** (place sur le tronc, azimut au pied, taille). */
const STEM_LEAVES = [
  [0.42, 1, 0.24],
  [0.62, 1 + 2.4, 0.28],
  [0.82, 1 + 4.8, 0.22],
] as const;

/** La recette de cette graine : la même, un peu dérangée. */
function recipeOf(seed: number): Recipe {
  const random = randomOf(seed);
  const around = (value: number, spread: number) =>
    value * (1 + (random() * 2 - 1) * spread);
  const nudge = (spread: number) => (random() * 2 - 1) * spread;
  return {
    sway: around(1, 0.3),
    heading: random() * Math.PI * 2,
    branches: BRANCHES.map(([along, azimuth, start, length], index) => ({
      along: along + nudge(0.04),
      azimuth: azimuth + nudge(0.5),
      start,
      length: around(length, 0.15),
      bend: index % 2 ? 1 : -1,
    })),
    tufts: TUFTS.map(([anchor, [x, y, z], radius, start, shade]) => ({
      anchor,
      offset: new Vector3(around(x, 0.2), around(y, 0.2), around(z, 0.15)),
      radius: around(radius, 0.12),
      start,
      shade,
      spin: random() * Math.PI * 2,
    })),
  };
}

function trunkHeight(g: number): number {
  return lerp(0.16, 3, g ** 1.1);
}

/** Rayon du tronc à cette hauteur : il s'affine, et s'évase au pied. */
function trunkRadius(t: number, g: number): number {
  const base = lerp(0.011, 0.27, g ** 1.45);
  const taper = 1 - lerp(0.35, 0.72, g) * t;
  const flare = 1 + 0.75 * Math.exp(-t * 10) * smooth(0.25, 1, g);
  return base * taper * flare;
}

/** Angle total de l'hélice du tronc : il se tord en poussant. */
function trunkTurn(g: number): number {
  return (0.5 + 1.7 * g) * Math.PI;
}

function trunkPoint(recipe: Recipe, t: number, g: number): Vector3 {
  const height = trunkHeight(g);
  const reach = recipe.sway * lerp(0.14, 0.085, smooth(0, 0.5, g)) * height;
  const rho = reach * (Math.sin(Math.PI * t) + 0.45 * t);
  const theta = recipe.heading + trunkTurn(g) * t + 1.4 * g;
  // Le pied est un peu sous le sol : aucun jour entre lui et la dalle.
  return new Vector3(
    rho * Math.cos(theta),
    rho * Math.sin(theta),
    -0.03 + height * t,
  );
}

function branchOf(
  recipe: Recipe,
  branch: Branch,
  g: number,
): { points: Vector3[]; radii: number[]; grown: number } {
  const grown = smooth(branch.start, 1, g);
  const azimuth = branch.azimuth + trunkTurn(g) * branch.along * 0.6;
  const out = new Vector3(Math.cos(azimuth), Math.sin(azimuth), 0);
  const side = new Vector3(-Math.sin(azimuth), Math.cos(azimuth), 0);
  const origin = trunkPoint(recipe, branch.along, g);
  const points: Vector3[] = [];
  const radii: number[] = [];
  const thickness = 0.55 * trunkRadius(branch.along, g) * smooth(0, 0.3, grown);
  for (let ring = 0; ring < BRANCH_RINGS; ring++) {
    const u = ring / (BRANCH_RINGS - 1);
    const local = out
      .clone()
      .multiplyScalar((u - 0.25 * u * u) * 0.95)
      .addScaledVector(UP, 0.3 * u + 0.5 * u * u)
      .addScaledVector(side, 0.14 * Math.sin(Math.PI * u) * branch.bend);
    points.push(origin.clone().addScaledVector(local, branch.length * grown));
    radii.push(thickness * (1 - 0.62 * u));
  }
  return { points, radii, grown };
}

// ---------------------------------------------------------------- les formes

/**
 * Un tube à pans le long de ces points, fermé d'une pointe : chaque anneau
 * est perpendiculaire au tube, et tourne de son `twist`.
 */
function tube(
  out: number[],
  points: ReadonlyArray<Vector3>,
  radii: ReadonlyArray<number>,
  sides: number,
  twists: ReadonlyArray<number>,
): void {
  const last = points.length - 1;
  let normal = new Vector3(1, 0, 0);
  let tangent = UP.clone();
  const ringAt: Vector3[][] = [];
  points.forEach((point, at) => {
    const along = points[Math.min(at + 1, last)]!.clone().sub(
      points[Math.max(at - 1, 0)]!,
    );
    if (along.length() > 1e-9) tangent = along.normalize();
    normal = normal.clone().addScaledVector(tangent, -normal.dot(tangent));
    if (normal.length() < 1e-6) {
      normal = new Vector3(1, 0, 0).cross(tangent);
      if (normal.length() < 1e-6) normal = new Vector3(0, 1, 0).cross(tangent);
    }
    normal.normalize();
    const binormal = tangent.clone().cross(normal);
    ringAt.push(
      Array.from({ length: sides }, (_, side) => {
        const angle = (Math.PI * 2 * side) / sides + twists[at]!;
        return point
          .clone()
          .addScaledVector(normal, Math.cos(angle) * radii[at]!)
          .addScaledVector(binormal, Math.sin(angle) * radii[at]!);
      }),
    );
  });
  for (let at = 0; at < last; at++) {
    const low = ringAt[at]!;
    const high = ringAt[at + 1]!;
    for (let side = 0; side < sides; side++) {
      const next = (side + 1) % sides;
      triangle(out, low[side]!, low[next]!, high[next]!);
      triangle(out, low[side]!, high[next]!, high[side]!);
    }
  }
  const tip = points[last]!.clone().addScaledVector(
    tangent,
    radii[last]! * 1.2,
  );
  const rim = ringAt[last]!;
  for (let side = 0; side < sides; side++) {
    triangle(out, rim[side]!, rim[(side + 1) % sides]!, tip);
  }
}

/** Un icosaèdre de rayon 1, vingt faces : le patron de chaque touffe. */
const ICOSAHEDRON = new IcosahedronGeometry(1, 0);

/**
 * Une touffe de feuillage : un icosaèdre cabossé, un peu aplati. `bumps`
 * donne ses bosses : le même hasard les redonne à chaque stade.
 */
function tuftAt(
  out: number[],
  center: Vector3,
  radius: number,
  spin: number,
  bumps: () => number,
): void {
  const positions = ICOSAHEDRON.getAttribute("position");
  // Chaque face a ses propres sommets : un même coin doit bouger pareil.
  const bumpAt = new Map<string, number>();
  const bumpOf = (corner: Vector3) => {
    const key = `${corner.x.toFixed(3)},${corner.y.toFixed(3)},${corner.z.toFixed(3)}`;
    let bump = bumpAt.get(key);
    if (bump === undefined) {
      bump = 0.88 + bumps() * 0.24;
      bumpAt.set(key, bump);
    }
    return bump;
  };
  const corners: Vector3[] = [];
  for (let vertex = 0; vertex < positions.count; vertex++) {
    const corner = new Vector3().fromBufferAttribute(positions, vertex);
    corner.multiplyScalar(bumpOf(corner)).applyAxisAngle(UP, spin);
    corner.z *= 0.82;
    corners.push(corner.multiplyScalar(radius).add(center));
  }
  for (let vertex = 0; vertex < corners.length; vertex += 3) {
    triangle(out, corners[vertex]!, corners[vertex + 1]!, corners[vertex + 2]!);
  }
}

const LEAF_CORNERS = [
  [0, 0, 0],
  [0.45, 0.3, 0.07],
  [0.45, -0.3, 0.07],
  [1, 0, 0.02],
  [0.5, 0, -0.05],
] as const;
const LEAF_FACES = [
  [0, 4, 1],
  [4, 3, 1],
  [0, 2, 4],
  [4, 2, 3],
] as const;

/** Une feuille plate, qui part de `origin` ; elle se voit des deux côtés. */
function leaf(
  out: number[],
  origin: Vector3,
  azimuth: number,
  elevation: number,
  size: number,
): void {
  const x = new Vector3(
    Math.cos(elevation) * Math.cos(azimuth),
    Math.cos(elevation) * Math.sin(azimuth),
    Math.sin(elevation),
  );
  const y = new Vector3(-Math.sin(azimuth), Math.cos(azimuth), 0);
  const z = x.clone().cross(y);
  const corners = LEAF_CORNERS.map(([along, across, above]) =>
    origin
      .clone()
      .addScaledVector(x, along * size)
      .addScaledVector(y, across * size)
      .addScaledVector(z, above * size),
  );
  for (const [a, b, c] of LEAF_FACES) {
    triangle(out, corners[a]!, corners[b]!, corners[c]!);
    triangle(out, corners[a]!, corners[c]!, corners[b]!);
  }
}

/** Donne cette teinte à ces sommets. */
function shade(shades: number[], vertices: number, value: number): void {
  for (let vertex = 0; vertex < vertices; vertex++) {
    shades.push(value, value, value);
  }
}
