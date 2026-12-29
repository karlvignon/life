import { Color, Vector3, type BufferGeometry } from "three";
import {
  MUSHROOM_GILLS_COLOR,
  MUSHROOM_SKIRT_COLOR,
  MUSHROOM_SPOT_COLOR,
  MUSHROOM_STEM_COLOR,
} from "./MapPalette";
import {
  boxScaleOf,
  clamp01,
  geometryOf,
  lerp,
  plantStageOf,
  plantTwistOf,
  plantVariantOf,
  pushTriangleAwayFrom,
  randomOf,
  scaleBy,
  sideOf,
  smooth,
  strip,
  type PlantTwist,
} from "./PlantGeometry";

/**
 * Des champignons dessinés par le code, sans fichier : la recette de
 * `blender/champignon/build_mushroom.py`, allégée. Un pied qui se tord, sa
 * collerette, un chapeau taché qui sort en boule et s'ouvre en ombrelle,
 * ses lamelles dessous ; plus tard, deux petits champignons à côté du
 * grand. De la géométrie seule : la scène la pose, la teinte et la met à sa
 * taille.
 *
 * Une graine et une pousse donnent toujours le même champignon. La carte
 * n'en dessine que `MUSHROOM_VARIANT_COUNT`, chacun à
 * `MUSHROOM_STAGE_COUNT` stades de sa pousse ; chaque case prend le sien
 * d'après son index, tourné et grandi à sa façon.
 */

/** Nombre de champignons différents sur une carte. */
export const MUSHROOM_VARIANT_COUNT = 4;
/** Nombre de stades dessinés, du bouton qui sort au champignon ouvert. */
export const MUSHROOM_STAGE_COUNT = 9;
/** Triangles qu'un champignon ne dépasse pas, ses petits compris. */
export const MUSHROOM_TRIANGLE_BUDGET = 320;
/**
 * Demi-largeur que le grand champignon ne dépasse pas, sa hauteur valant 1.
 * Ses petits poussent à côté : avec eux, il ne dépasse pas
 * `MUSHROOM_HALF_REACH`.
 */
export const MUSHROOM_HALF_SPREAD = 0.7;
export const MUSHROOM_HALF_REACH = 1.05;
/** Pousses entre lesquelles le chapeau passe du pâle à sa couleur. */
const CAP_FROM_GROWTH = 0.05;
const CAP_UNTIL_GROWTH = 0.6;
/** En deçà, un champignon n'est pas encore sorti : rien à dessiner. */
const SPROUTED = 0.02;
const SPOT_SIDES = 5;

/** Le chapeau d'un côté, tout ce qui a sa propre couleur de l'autre. */
export interface MushroomGeometry {
  /** Les chapeaux : ils prennent la couleur du champignon. */
  readonly cap: BufferGeometry;
  /** Pieds, collerette, lamelles et taches, chacun de sa couleur (`color`). */
  readonly body: BufferGeometry;
}

/** Les champignons d'une carte : chaque variante, à chacun de ses stades. */
export function createMushroomVariants(): ReadonlyArray<
  ReadonlyArray<MushroomGeometry>
> {
  return Array.from({ length: MUSHROOM_VARIANT_COUNT }, (_, variant) =>
    Array.from({ length: MUSHROOM_STAGE_COUNT }, (_, stage) =>
      generateMushroom(variant + 1, stage / (MUSHROOM_STAGE_COUNT - 1)),
    ),
  );
}

/** La variante du champignon de cette case. */
export function mushroomVariantOf(cellIndex: number): number {
  return plantVariantOf(cellIndex, MUSHROOM_VARIANT_COUNT);
}

/** Le stade dessiné d'un champignon à cette pousse, entre 0 et 1. */
export function mushroomStageOf(growthRatio: number): number {
  return plantStageOf(growthRatio, MUSHROOM_STAGE_COUNT);
}

/** Le tour et la taille du champignon de cette case. */
export function mushroomTwistOf(cellIndex: number): PlantTwist {
  return plantTwistOf(cellIndex);
}

/**
 * Part de sa couleur qu'a le chapeau à cette pousse : 0 pour le bouton pâle
 * qui sort de terre, 1 une fois le chapeau ouvert.
 */
export function mushroomCapAge(growthRatio: number): number {
  return clamp01(
    (growthRatio - CAP_FROM_GROWTH) / (CAP_UNTIL_GROWTH - CAP_FROM_GROWTH),
  );
}

/**
 * Le champignon de cette graine, à cette pousse (0 : il sort de terre, 1 :
 * il est ouvert) : le grand est haut de 1, son pied sur la hauteur 0.
 */
export function generateMushroom(seed: number, growth = 1): MushroomGeometry {
  const recipe = recipeOf(seed);
  const g = clamp01(growth);
  const parts: Parts = { cap: [], body: [], colors: [] };

  addMushroom(parts, recipe.main, new Vector3(), 1, g, MAIN_DETAIL);
  // La taille est celle du grand : ses petits ne le font pas rétrécir.
  const scale = boxScaleOf([parts.cap, parts.body], MUSHROOM_HALF_SPREAD);

  // Deux petits champignons sortent plus tard, à côté du grand.
  for (const little of recipe.littles) {
    const size = little.size * smooth(little.start, little.start + 0.12, g);
    if (size <= SPROUTED) continue;
    const age = little.age * smooth(little.start, 1, g);
    addMushroom(parts, little.look, little.base, size, age, LITTLE_DETAIL);
  }

  scaleBy([parts.cap, parts.body], scale);
  return {
    cap: geometryOf(parts.cap),
    body: geometryOf(parts.body, parts.colors),
  };
}

// ---------------------------------------------------------------- la recette

interface Spot {
  /** Sa place entre le sommet du chapeau (0) et son bord (1). */
  readonly along: number;
  readonly azimuth: number;
  readonly size: number;
}

/** Ce qui fait un champignon : ce que sa graine change à la recette. */
interface Look {
  /** Le côté vers lequel son pied part. */
  readonly phase: number;
  /** Les creux du chapeau, par anneau puis par pan, juste sous 1. */
  readonly dents: ReadonlyArray<ReadonlyArray<number>>;
  /** Les ondulations du bord du chapeau, par pan. */
  readonly lifts: ReadonlyArray<number>;
  readonly spots: ReadonlyArray<Spot>;
}

interface Little {
  readonly look: Look;
  /** Où il sort, depuis le pied du grand. */
  readonly base: Vector3;
  /** Sa taille d'adulte, celle du grand valant 1. */
  readonly size: number;
  /** La pousse du grand à laquelle il sort. */
  readonly start: number;
  /** Sa pousse quand le grand est adulte : il reste plus fermé. */
  readonly age: number;
}

interface Recipe {
  readonly main: Look;
  readonly littles: ReadonlyArray<Little>;
}

/** Finesse d'un champignon : le grand a plus de pans que ses petits. */
interface Detail {
  readonly stemRings: number;
  readonly stemSides: number;
  readonly capRings: number;
  readonly capSides: number;
  readonly skirt: boolean;
  readonly spots: ReadonlyArray<readonly [number, number, number]>;
}

/** (place entre le sommet et le bord, azimut, taille). */
const MAIN_SPOTS = [
  [0.16, 0.4, 0.13],
  [0.42, 1.5, 0.11],
  [0.5, 3.0, 0.15],
  [0.4, 4.6, 0.1],
  [0.74, 1.2, 0.13],
  [0.78, 3.6, 0.12],
  [0.76, 5.4, 0.12],
] as const;
const LITTLE_SPOTS = [
  [0.2, 0.4, 0.15],
  [0.62, 2.4, 0.14],
  [0.66, 4.6, 0.13],
] as const;

const MAIN_DETAIL: Detail = {
  stemRings: 4,
  stemSides: 6,
  capRings: 4,
  capSides: 8,
  skirt: true,
  spots: MAIN_SPOTS,
};
const LITTLE_DETAIL: Detail = {
  stemRings: 3,
  stemSides: 5,
  capRings: 3,
  capSides: 6,
  skirt: false,
  spots: LITTLE_SPOTS,
};

/** (où il sort, taille, début de pousse, pousse d'adulte, côté du pied). */
const LITTLES = [
  [1.05, -0.55, 0.5, 0.34, 0.78, 2.6],
  [-0.95, -0.25, 0.36, 0.5, 0.66, 4.4],
] as const;

/** La recette de cette graine : la même, un peu dérangée. */
function recipeOf(seed: number): Recipe {
  const random = randomOf(seed);
  const around = (value: number, spread: number) =>
    value * (1 + (random() * 2 - 1) * spread);
  const nudge = (spread: number) => (random() * 2 - 1) * spread;
  const lookOf = (phase: number, detail: Detail): Look => ({
    phase: phase + nudge(1.2),
    dents: Array.from({ length: detail.capRings }, () =>
      Array.from({ length: detail.capSides }, () => 0.93 + random() * 0.07),
    ),
    lifts: Array.from({ length: detail.capSides }, () => nudge(0.05)),
    spots: detail.spots.map(([along, azimuth, size]) => ({
      along: clamp01(along + nudge(0.05)),
      azimuth: azimuth + nudge(0.5),
      size: around(size, 0.15),
    })),
  });
  const main = lookOf(0.6, MAIN_DETAIL);
  // Les petits tournent ensemble autour du grand.
  const turn = random() * Math.PI * 2;
  return {
    main,
    littles: LITTLES.map(([x, y, size, start, age, phase]) => {
      const reach = around(1, 0.1);
      return {
        look: lookOf(phase, LITTLE_DETAIL),
        base: new Vector3(x, y, 0)
          .applyAxisAngle(new Vector3(0, 0, 1), turn)
          .multiplyScalar(reach),
        size: around(size, 0.15),
        start,
        age,
      };
    }),
  };
}

// ---------------------------------------------------------------- les formes

interface Parts {
  readonly cap: number[];
  readonly body: number[];
  /** La couleur de chaque sommet de `body`. */
  readonly colors: number[];
}

const STEM = new Color(MUSHROOM_STEM_COLOR);
const SKIRT = new Color(MUSHROOM_SKIRT_COLOR);
const GILLS = new Color(MUSHROOM_GILLS_COLOR);
const SPOT = new Color(MUSHROOM_SPOT_COLOR);

/** Ajoute un champignon de cette taille, sorti de terre en `base`. */
function addMushroom(
  parts: Parts,
  look: Look,
  base: Vector3,
  size: number,
  g: number,
  detail: Detail,
): void {
  const opening = smooth(0.15, 0.78, g);
  /** Ajoute un triangle du corps, de cette couleur, tourné vers le dehors. */
  const paint = (
    color: Color,
    inside: Vector3,
    a: Vector3,
    b: Vector3,
    c: Vector3,
  ) => {
    pushTriangleAwayFrom(parts.body, inside, a, b, c);
    for (let vertex = 0; vertex < 3; vertex++) {
      parts.colors.push(color.r, color.g, color.b);
    }
  };

  // Le pied : il s'allonge, s'épaissit et se tord.
  const height = lerp(0.05, 1.9, g ** 1.05) * size;
  const footRadius = lerp(0.03, 0.24, g ** 1.2) * size;
  const stemPoint = (t: number) => {
    const rho = 0.11 * height * (0.6 * Math.sin(Math.PI * t) + 0.5 * t);
    const theta = look.phase + (0.3 + g) * Math.PI * t + 1.2 * g;
    return new Vector3(
      rho * Math.cos(theta),
      rho * Math.sin(theta),
      // Le pied est un peu sous le sol : aucun jour entre lui et la dalle.
      -0.02 * size + height * t,
    ).add(base);
  };
  const stemRadius = (t: number) =>
    footRadius * (1 - 0.3 * t) * (1 + 0.75 * Math.exp(-t * 7));

  let normal = new Vector3(1, 0, 0);
  let axis = new Vector3(0, 0, 1);
  const centers: Vector3[] = [];
  const stemRings: Vector3[][] = [];
  for (let ring = 0; ring < detail.stemRings; ring++) {
    centers.push(stemPoint(ring / (detail.stemRings - 1)));
  }
  centers.forEach((center, ring) => {
    const t = ring / (detail.stemRings - 1);
    const along = centers[Math.min(ring + 1, centers.length - 1)]!.clone().sub(
      centers[Math.max(ring - 1, 0)]!,
    );
    if (along.length() > 1e-9) axis = along.normalize();
    normal = sideOf(normal, axis);
    const binormal = axis.clone().cross(normal);
    stemRings.push(
      Array.from({ length: detail.stemSides }, (_, side) => {
        const angle =
          (Math.PI * 2 * side) / detail.stemSides + 0.9 * Math.PI * g * t;
        return center
          .clone()
          .addScaledVector(normal, Math.cos(angle) * stemRadius(t))
          .addScaledVector(binormal, Math.sin(angle) * stemRadius(t));
      }),
    );
  });
  for (let ring = 0; ring + 1 < stemRings.length; ring++) {
    const middle = centers[ring]!.clone().lerp(centers[ring + 1]!, 0.5);
    strip(stemRings[ring]!, stemRings[ring + 1]!, (a, b, c) =>
      paint(STEM, middle, a, b, c),
    );
  }
  const top = stemPoint(1);

  // La collerette du pied : elle apparaît quand le chapeau s'ouvre.
  if (detail.skirt && opening > SPROUTED) {
    const at = stemPoint(0.64);
    const radius = stemRadius(0.64);
    const ringAt = (reach: number, drop: number) =>
      Array.from({ length: detail.stemSides }, (_, side) => {
        const angle = (Math.PI * 2 * side) / detail.stemSides + 0.4;
        return new Vector3(
          reach * Math.cos(angle),
          reach * Math.sin(angle),
          drop,
        ).add(at);
      });
    const under = at.clone().add(new Vector3(0, 0, -radius * 4));
    strip(
      ringAt(radius * 0.95, 0),
      ringAt(radius * (1 + 1.15 * opening), -0.13 * size * opening),
      (a, b, c) => paint(SKIRT, under, a, b, c),
    );
  }

  // Le chapeau : une boule fermée, qui s'ouvre en ombrelle.
  const capRadius =
    (0.05 + 0.29 * smooth(0, 0.35, g) + 0.93 * smooth(0.15, 0.9, g)) * size;
  const capHeight = capRadius * lerp(1.12, 0.62, opening);
  const phiMax = lerp(2.5, 1.36, opening);
  const rimZ = -0.14 * capRadius * opening;
  const centerZ = rimZ - capHeight * Math.cos(phiMax);
  const spin = look.phase + 1.6 * g;
  const side = sideOf(new Vector3(1, 0, 0), axis);
  const across = axis.clone().cross(side);
  const radial = (azimuth: number) =>
    side
      .clone()
      .multiplyScalar(Math.cos(azimuth + spin))
      .addScaledVector(across, Math.sin(azimuth + spin));
  /** Un point à cette hauteur de l'axe du chapeau, à cette distance. */
  const capPoint = (z: number, azimuth: number, reach: number) =>
    top
      .clone()
      .addScaledVector(axis, z)
      .addScaledVector(radial(azimuth), reach);
  const heart = top.clone().addScaledVector(axis, centerZ);
  const apex = top.clone().addScaledVector(axis, centerZ + capHeight);
  const capRings: Vector3[][] = [];
  for (let ring = 0; ring < detail.capRings; ring++) {
    const phi = (phiMax * (ring + 1)) / detail.capRings;
    const rim = ring === detail.capRings - 1;
    capRings.push(
      Array.from({ length: detail.capSides }, (_, pan) =>
        capPoint(
          centerZ +
            capHeight * Math.cos(phi) +
            (rim ? look.lifts[pan]! * capRadius * opening : 0),
          (Math.PI * 2 * pan) / detail.capSides,
          capRadius * Math.sin(phi) * look.dents[ring]![pan]!,
        ),
      ),
    );
  }
  const crown = capRings[0]!;
  crown.forEach((corner, pan) => {
    pushTriangleAwayFrom(
      parts.cap,
      heart,
      apex,
      corner,
      crown[(pan + 1) % crown.length]!,
    );
  });
  for (let ring = 0; ring + 1 < capRings.length; ring++) {
    strip(capRings[ring]!, capRings[ring + 1]!, (a, b, c) =>
      pushTriangleAwayFrom(parts.cap, heart, a, b, c),
    );
  }

  // Les lamelles : le dessous du chapeau, du bord jusqu'au pied.
  const collar = Array.from({ length: detail.capSides }, (_, pan) =>
    capPoint(0, (Math.PI * 2 * pan) / detail.capSides, stemRadius(1) * 0.9),
  );
  strip(capRings[capRings.length - 1]!, collar, (a, b, c) =>
    paint(GILLS, apex, a, b, c),
  );

  // Les taches, posées sur le chapeau.
  // Un chapeau à pans est en retrait de sa forme ronde : les taches aussi.
  const flat = (1 + Math.cos(Math.PI / detail.capSides)) / 2;
  for (const spot of look.spots) {
    const phi = phiMax * spot.along;
    const out = radial(spot.azimuth);
    const center = capPoint(
      centerZ + capHeight * Math.cos(phi),
      spot.azimuth,
      capRadius * Math.sin(phi) * flat,
    );
    let facing = out
      .clone()
      .multiplyScalar(Math.sin(phi) * capHeight)
      .addScaledVector(axis, Math.cos(phi) * capRadius);
    facing = facing.length() > 1e-9 ? facing.normalize() : axis.clone();
    let u = axis.clone().cross(facing);
    u = u.length() > 1e-6 ? u.normalize() : side.clone();
    const v = facing.clone().cross(u);
    const reach = spot.size * capRadius * lerp(0.7, 1, opening);
    const peak = center.clone().addScaledVector(facing, 0.035 * capRadius);
    const rim = Array.from({ length: SPOT_SIDES }, (_, corner) => {
      const angle = (Math.PI * 2 * corner) / SPOT_SIDES + spot.azimuth;
      return center
        .clone()
        .addScaledVector(facing, 0.012 * capRadius)
        .addScaledVector(u, reach * Math.cos(angle))
        .addScaledVector(v, reach * Math.sin(angle));
    });
    rim.forEach((corner, at) => {
      paint(SPOT, heart, peak, corner, rim[(at + 1) % rim.length]!);
    });
  }
}
