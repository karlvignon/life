import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";

/**
 * Ce que partagent les plantes dessinées par le code (`TreeGenerator.ts`,
 * `MushroomGenerator.ts`) : le calcul de leurs recettes, le hasard d'une
 * graine, et le passage de la recette à la géométrie de la scène.
 *
 * Une recette compte en mètres de Blender, la hauteur sur z ; la géométrie
 * rendue a la hauteur sur y, et vaut 1 de haut.
 */

/** Écart de taille d'une case à l'autre, autour de 1. */
const STATURE_SPREAD = 0.12;

/** Le haut, dans le repère d'une recette. */
export const UP = new Vector3(0, 0, 1);

/** Ce qui distingue la plante d'une case de sa voisine de même variante. */
export interface PlantTwist {
  /** Tour sur elle-même, en radians. */
  readonly angle: number;
  /** Sa taille rapportée à celle d'une plante moyenne. */
  readonly stature: number;
}

/** La variante de la plante de cette case, parmi tant. */
export function plantVariantOf(cellIndex: number, variants: number): number {
  return scramble(cellIndex) % variants;
}

/** Le stade dessiné d'une plante à cette pousse, parmi tant. */
export function plantStageOf(growthRatio: number, stages: number): number {
  return Math.round(clamp01(growthRatio) * (stages - 1));
}

/** Le tour et la taille de la plante de cette case. */
export function plantTwistOf(cellIndex: number): PlantTwist {
  const bits = scramble(cellIndex ^ 0x9e3779b9);
  const turn = (bits & 0xffff) / 0x10000;
  const size = (bits >>> 16) / 0x10000;
  return {
    angle: turn * Math.PI * 2,
    stature: 1 + (size * 2 - 1) * STATURE_SPREAD,
  };
}

/** Ajoute ce triangle, du repère de la recette à celui de la scène. */
export function pushTriangle(
  out: number[],
  a: Vector3,
  b: Vector3,
  c: Vector3,
): void {
  // La hauteur passe de z à y : un quart de tour, qui garde l'endroit des faces.
  out.push(a.x, a.z, -a.y, b.x, b.z, -b.y, c.x, c.z, -c.y);
}

/** Ajoute ce triangle, tourné pour regarder loin de ce point du dedans. */
export function pushTriangleAwayFrom(
  out: number[],
  inside: Vector3,
  a: Vector3,
  b: Vector3,
  c: Vector3,
): void {
  const facing = b.clone().sub(a).cross(c.clone().sub(a));
  const outward = a.clone().add(b).add(c).divideScalar(3).sub(inside);
  if (facing.dot(outward) < 0) pushTriangle(out, a, c, b);
  else pushTriangle(out, a, b, c);
}

/**
 * Met la plante à la taille de sa boîte : haute de 1 au plus, large de
 * `halfSpread` de chaque côté de son pied au plus, sans la déformer.
 */
export function fitToBox(
  parts: ReadonlyArray<number[]>,
  halfSpread: number,
): void {
  scaleBy(parts, boxScaleOf(parts, halfSpread));
}

/** L'échelle qui met ces triangles à la taille de cette boîte. */
export function boxScaleOf(
  parts: ReadonlyArray<number[]>,
  halfSpread: number,
): number {
  let top = 0;
  let spread = 0;
  for (const part of parts) {
    for (let at = 0; at < part.length; at += 3) {
      spread = Math.max(spread, Math.abs(part[at]!), Math.abs(part[at + 2]!));
      top = Math.max(top, part[at + 1]!);
    }
  }
  return Math.min(1 / top, halfSpread / spread);
}

/** Grandit ou rétrécit ces triangles, depuis le pied de la plante. */
export function scaleBy(parts: ReadonlyArray<number[]>, scale: number): void {
  for (const part of parts) {
    for (let at = 0; at < part.length; at++) part[at]! *= scale;
  }
}

/** Une direction perpendiculaire à `axis`, au plus près de `wanted`. */
export function sideOf(wanted: Vector3, axis: Vector3): Vector3 {
  const side = wanted.clone().addScaledVector(axis, -wanted.dot(axis));
  if (side.length() < 1e-6) {
    side.set(0, 1, 0).addScaledVector(axis, -axis.y);
  }
  return side.normalize();
}

/** Les triangles de la bande entre deux anneaux d'autant de pans. */
export function strip(
  from: ReadonlyArray<Vector3>,
  to: ReadonlyArray<Vector3>,
  add: (a: Vector3, b: Vector3, c: Vector3) => void,
): void {
  for (let side = 0; side < from.length; side++) {
    const next = (side + 1) % from.length;
    add(from[side]!, from[next]!, to[next]!);
    add(from[side]!, to[next]!, to[side]!);
  }
}

/** La géométrie de ces triangles ; `colors` : une teinte par sommet. */
export function geometryOf(
  positions: number[],
  colors?: number[],
): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  if (colors) {
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  }
  // Sans index, chaque face a ses sommets : ses normales la laissent plate.
  geometry.computeVertexNormals();
  return geometry;
}

export function lerp(from: number, to: number, x: number): number {
  return from + (to - from) * x;
}

export function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

/** De 0 à 1 entre `from` et `to`, en douceur aux deux bouts. */
export function smooth(from: number, to: number, x: number): number {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** Un hasard qui ne dépend que de sa graine (mulberry32), dans [0, 1[. */
export function randomOf(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x100000000;
  };
}

/** Brouille un entier : deux cases voisines n'ont rien en commun. */
export function scramble(value: number): number {
  let mixed = value >>> 0;
  mixed = Math.imul(mixed ^ (mixed >>> 16), 0x85ebca6b);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);
  return (mixed ^ (mixed >>> 16)) >>> 0;
}
