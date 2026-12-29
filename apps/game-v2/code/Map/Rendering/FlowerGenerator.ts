import { Color, Vector3, type BufferGeometry } from "three";
import {
  FLOWER_DARK_LEAF_COLOR,
  FLOWER_HEART_COLOR,
  FLOWER_LEAF_COLOR,
  FLOWER_SEPAL_COLOR,
  FLOWER_STEM_COLOR,
} from "./MapPalette";
import {
  clamp01,
  fitToBox,
  geometryOf,
  lerp,
  plantStageOf,
  plantTwistOf,
  plantVariantOf,
  pushTriangle,
  randomOf,
  sideOf,
  smooth,
  strip,
  type PlantTwist,
} from "./PlantGeometry";

/**
 * Des fleurs dessinées par le code, sans fichier : la recette de
 * `blender/fleur/build_flower.py`, allégée. Une tige qui penche, ses
 * grandes feuilles, et au bout un bouton serré comme une endive, qui grandit
 * fermé puis s'ouvre par couches autour d'un cœur jaune. De la géométrie
 * seule : la scène la pose, la teinte et la met à sa taille.
 *
 * Pétales et feuilles sont des lames sans épaisseur : elles se dessinent
 * des deux côtés.
 *
 * Une graine et une pousse donnent toujours la même fleur. La carte n'en
 * dessine que `FLOWER_VARIANT_COUNT`, chacune à `FLOWER_STAGE_COUNT` stades
 * de sa pousse ; chaque case prend la sienne d'après son index, tournée et
 * grandie à sa façon.
 */

/** Nombre de fleurs différentes sur une carte. */
export const FLOWER_VARIANT_COUNT = 4;
/** Nombre de stades dessinés, du petit bouton à la fleur ouverte. */
export const FLOWER_STAGE_COUNT = 9;
/** Triangles qu'une fleur ne dépasse pas. */
export const FLOWER_TRIANGLE_BUDGET = 340;
/** Demi-largeur que la fleur ne dépasse pas, sa hauteur valant 1. */
export const FLOWER_HALF_SPREAD = 0.55;
/** Pousses entre lesquelles les pétales passent du pâle à leur couleur. */
const PETAL_FROM_GROWTH = 0.35;
const PETAL_UNTIL_GROWTH = 0.8;
/** En deçà, une feuille n'est pas encore sortie : rien à dessiner. */
const SPROUTED = 0.02;

const STEM_RINGS = 5;
const STEM_SIDES = 5;
/** Rangées de sommets d'un pétale, de sa base à sa pointe. */
const PETAL_ROWS = 4;
/** Celles d'un sépale, plus court. */
const SEPAL_ROWS = 3;
const SEPAL_COUNT = 5;

/** Les teintes des couches de pétales, du dehors vers le cœur. */
const PETAL_SHADES = [0.8, 0.98, 1.16];

/** Les pétales d'un côté, tout ce qui a sa propre couleur de l'autre. */
export interface FlowerGeometry {
  /**
   * Les pétales : ils prennent la couleur de la fleur, que leur teinte
   * (`color`) nuance d'une couche à l'autre.
   */
  readonly petals: BufferGeometry;
  /** Tige, feuilles, sépales et cœur, chacun de sa couleur (`color`). */
  readonly body: BufferGeometry;
}

/** Les fleurs d'une carte : chaque variante, à chacun de ses stades. */
export function createFlowerVariants(): ReadonlyArray<
  ReadonlyArray<FlowerGeometry>
> {
  return Array.from({ length: FLOWER_VARIANT_COUNT }, (_, variant) =>
    Array.from({ length: FLOWER_STAGE_COUNT }, (_, stage) =>
      generateFlower(variant + 1, stage / (FLOWER_STAGE_COUNT - 1)),
    ),
  );
}

/** La variante de la fleur de cette case. */
export function flowerVariantOf(cellIndex: number): number {
  return plantVariantOf(cellIndex, FLOWER_VARIANT_COUNT);
}

/** Le stade dessiné d'une fleur à cette pousse, entre 0 et 1. */
export function flowerStageOf(growthRatio: number): number {
  return plantStageOf(growthRatio, FLOWER_STAGE_COUNT);
}

/** Le tour et la taille de la fleur de cette case. */
export function flowerTwistOf(cellIndex: number): PlantTwist {
  return plantTwistOf(cellIndex);
}

/**
 * Part de leur couleur qu'ont les pétales à cette pousse : 0 pour le bouton
 * pâle, 1 une fois la fleur ouverte.
 */
export function flowerPetalAge(growthRatio: number): number {
  return clamp01(
    (growthRatio - PETAL_FROM_GROWTH) /
      (PETAL_UNTIL_GROWTH - PETAL_FROM_GROWTH),
  );
}

/**
 * La fleur de cette graine, à cette pousse (0 : un petit bouton fermé, 1 :
 * elle est ouverte) : haute de 1, son pied sur la hauteur 0.
 */
export function generateFlower(seed: number, growth = 1): FlowerGeometry {
  const recipe = recipeOf(seed);
  const g = clamp01(growth);
  const petals: Blades = { positions: [], colors: [] };
  const body: Blades = { positions: [], colors: [] };

  // La tige : elle s'allonge, s'épaissit, se tord et penche.
  const height = lerp(0.07, 2.2, g ** 0.95);
  const radius = lerp(0.012, 0.075, g ** 1.1);
  const stemPoint = (t: number) => {
    const sway =
      0.09 * height * Math.sin(Math.PI * t * 1.3 + 2.0 * g + recipe.sway);
    const lean = recipe.lean * height * t * t;
    return new Vector3(
      sway * Math.cos(recipe.heading) + lean * Math.sin(recipe.heading),
      sway * Math.sin(recipe.heading) - lean * Math.cos(recipe.heading),
      // Le pied est un peu sous le sol : aucun jour entre lui et la dalle.
      -0.02 + height * t,
    );
  };
  const centers = Array.from({ length: STEM_RINGS }, (_, ring) =>
    stemPoint(ring / (STEM_RINGS - 1)),
  );
  let normal = new Vector3(1, 0, 0);
  let axis = new Vector3(0, 0, 1);
  const rings = centers.map((center, ring) => {
    const t = ring / (STEM_RINGS - 1);
    const along = centers[Math.min(ring + 1, STEM_RINGS - 1)]!.clone().sub(
      centers[Math.max(ring - 1, 0)]!,
    );
    if (along.length() > 1e-9) axis = along.normalize();
    normal = sideOf(normal, axis);
    const binormal = axis.clone().cross(normal);
    const reach = radius * (1 - 0.3 * t);
    return Array.from({ length: STEM_SIDES }, (_, side) => {
      const angle = (Math.PI * 2 * side) / STEM_SIDES + 1.1 * Math.PI * g * t;
      return center
        .clone()
        .addScaledVector(normal, Math.cos(angle) * reach)
        .addScaledVector(binormal, Math.sin(angle) * reach);
    });
  });
  for (let ring = 0; ring + 1 < rings.length; ring++) {
    strip(rings[ring]!, rings[ring + 1]!, (a, b, c) =>
      paint(body, STEM, a, b, c),
    );
  }
  const top = stemPoint(1);
  const head: Frame = frameOf(axis);

  // Le bouton : il grandit longtemps fermé, comme une endive.
  const bud = lerp(0.11, 1.45, smooth(0, 0.8, g));
  const spin = 1.8 * g + recipe.spin;

  LAYERS.forEach((layer, at) => {
    const opening = smooth(layer.opens[0], layer.opens[1], g);
    const heart = at >= PETAL_SHADES.length;
    const into = heart ? body : petals;
    const color = heart ? HEART : shadeOf(PETAL_SHADES[at]!);
    for (let petal = 0; petal < layer.count; petal++) {
      const length = layer.length * recipe.lengths[at]![petal]!;
      addBlade(into, color, top, head, PETAL_ROWS, {
        azimuth: spin + (Math.PI * 2 * petal) / layer.count + 0.7 * at,
        reach: layer.reach * bud,
        rise: layer.rise * bud,
        length: length * bud * lerp(1, 1.18, opening),
        width: 0.75 * length * bud * lerp(0.55, 1.45, opening),
        bendAtBase: lerp(layer.closed[0], layer.opened[0], opening),
        bendAtTip: lerp(layer.closed[1], layer.opened[1], opening),
        flat: layer.flat * opening,
        twist: 0.55 * (1 - opening),
        blunt: opening,
      });
    }
  });

  // Les sépales, à la base du bouton : ils se rabattent quand il s'ouvre.
  const unfolding = smooth(0.48, 0.8, g);
  for (let sepal = 0; sepal < SEPAL_COUNT; sepal++) {
    addBlade(body, SEPAL, top, head, SEPAL_ROWS, {
      azimuth: spin + (Math.PI * 2 * (sepal + 0.5)) / SEPAL_COUNT,
      reach: 0.105 * bud,
      rise: -0.01 * bud,
      length: 0.4 * bud,
      width: 0.22 * bud,
      bendAtBase: lerp(30, 80, unfolding),
      bendAtTip: lerp(-15, 150, unfolding),
      flat: 0.6 * unfolding,
      twist: 0.3 * (1 - unfolding),
      blunt: 0,
    });
  }

  // Les grandes feuilles, le long de la tige.
  recipe.leaves.forEach((leaf, at) => {
    const grown = smooth(leaf.start, leaf.start + 0.42, g);
    if (grown <= SPROUTED) return;
    addBlade(
      body,
      at % 2 ? DARK_LEAF : LEAF,
      stemPoint(leaf.along),
      WORLD,
      PETAL_ROWS,
      {
        azimuth: leaf.azimuth + 0.9 * g,
        reach: 0,
        rise: 0,
        length: leaf.length * grown,
        width: 0.44 * leaf.length * grown,
        bendAtBase: lerp(8, 42, grown),
        bendAtTip: lerp(15, 112, grown),
        flat: 1,
        twist: 0.25 * (1 - grown),
        blunt: 0,
      },
    );
  });

  fitToBox([petals.positions, body.positions], FLOWER_HALF_SPREAD);
  return {
    petals: geometryOf(petals.positions, petals.colors),
    body: geometryOf(body.positions, body.colors),
  };
}

// ---------------------------------------------------------------- la recette

interface Layer {
  readonly count: number;
  readonly length: number;
  /** D'où part un pétale : sa distance à l'axe, sa hauteur. */
  readonly reach: number;
  readonly rise: number;
  /** Pousses entre lesquelles la couche s'ouvre. */
  readonly opens: readonly [number, number];
  /** Inclinaison à la base puis à la pointe, en degrés, fermée et ouverte. */
  readonly closed: readonly [number, number];
  readonly opened: readonly [number, number];
  /** À quel point le pétale ouvert s'aplatit. */
  readonly flat: number;
}

/** Les couches de pétales, du dehors vers le cœur ; la dernière est le cœur. */
const LAYERS: ReadonlyArray<Layer> = [
  {
    count: 5,
    length: 1,
    reach: 0.1,
    rise: 0,
    opens: [0.52, 0.86],
    closed: [28, -40],
    opened: [58, 102],
    flat: 0.5,
  },
  {
    count: 5,
    length: 0.9,
    reach: 0.08,
    rise: 0.02,
    opens: [0.58, 0.92],
    closed: [28, -40],
    opened: [40, 72],
    flat: 0.38,
  },
  {
    count: 4,
    length: 0.78,
    reach: 0.06,
    rise: 0.04,
    opens: [0.64, 0.96],
    closed: [26, -42],
    opened: [26, 42],
    flat: 0.22,
  },
  {
    count: 3,
    length: 0.6,
    reach: 0.035,
    rise: 0.06,
    opens: [0.72, 1],
    closed: [24, -44],
    opened: [14, 0],
    flat: 0.06,
  },
];

/** (place sur la tige, azimut, longueur, pousse à laquelle elle sort). */
const LEAVES = [
  [0.16, 0.5, 1.4, 0.12],
  [0.34, 3.0, 1.25, 0.24],
  [0.52, 5.1, 1.0, 0.36],
] as const;

interface Leaf {
  readonly along: number;
  readonly azimuth: number;
  readonly length: number;
  readonly start: number;
}

/** Ce que la graine change à la recette. */
interface Recipe {
  /** Le côté vers lequel la tige penche, et de combien. */
  readonly heading: number;
  readonly lean: number;
  readonly sway: number;
  readonly spin: number;
  /** La longueur de chaque pétale, par couche, autour de 1. */
  readonly lengths: ReadonlyArray<ReadonlyArray<number>>;
  readonly leaves: ReadonlyArray<Leaf>;
}

/** La recette de cette graine : la même, un peu dérangée. */
function recipeOf(seed: number): Recipe {
  const random = randomOf(seed);
  const nudge = (spread: number) => (random() * 2 - 1) * spread;
  const turn = random() * Math.PI * 2;
  return {
    heading: random() * Math.PI * 2,
    lean: 0.2 + nudge(0.08),
    sway: nudge(1.5),
    spin: random() * Math.PI * 2,
    lengths: LAYERS.map(({ count }) =>
      Array.from({ length: count }, () => 1 + nudge(0.08)),
    ),
    leaves: LEAVES.map(([along, azimuth, length, start]) => ({
      along: along + nudge(0.04),
      azimuth: azimuth + turn + nudge(0.4),
      length: length * (1 + nudge(0.15)),
      start,
    })),
  };
}

// ---------------------------------------------------------------- les formes

/** Des triangles et la couleur de chacun de leurs sommets. */
interface Blades {
  readonly positions: number[];
  readonly colors: number[];
}

/** Un repère : deux côtés et l'axe autour duquel une lame s'enroule. */
interface Frame {
  readonly normal: Vector3;
  readonly binormal: Vector3;
  readonly axis: Vector3;
}

const WORLD: Frame = {
  normal: new Vector3(1, 0, 0),
  binormal: new Vector3(0, 1, 0),
  axis: new Vector3(0, 0, 1),
};

const STEM = new Color(FLOWER_STEM_COLOR);
const SEPAL = new Color(FLOWER_SEPAL_COLOR);
const LEAF = new Color(FLOWER_LEAF_COLOR);
const DARK_LEAF = new Color(FLOWER_DARK_LEAF_COLOR);
const HEART = new Color(FLOWER_HEART_COLOR);

/** Une teinte : elle nuance la couleur de la fleur sans la changer. */
function shadeOf(shade: number): Color {
  return new Color(shade, shade, shade);
}

/** Le repère dont l'axe est celui-ci. */
function frameOf(axis: Vector3): Frame {
  const normal = sideOf(new Vector3(1, 0, 0), axis);
  return { normal, binormal: axis.clone().cross(normal), axis };
}

function paint(
  into: Blades,
  color: Color,
  a: Vector3,
  b: Vector3,
  c: Vector3,
): void {
  pushTriangle(into.positions, a, b, c);
  for (let vertex = 0; vertex < 3; vertex++) {
    into.colors.push(color.r, color.g, color.b);
  }
}

interface BladeShape {
  readonly azimuth: number;
  /** D'où elle part : sa distance à l'axe, sa hauteur. */
  readonly reach: number;
  readonly rise: number;
  readonly length: number;
  readonly width: number;
  /**
   * Son inclinaison à la base et à la pointe, en degrés depuis l'axe :
   * négative vers l'axe (bouton fermé), positive vers le dehors.
   */
  readonly bendAtBase: number;
  readonly bendAtTip: number;
  /** De 0 (enroulée autour de l'axe) à 1 (à plat). */
  readonly flat: number;
  readonly twist: number;
  /** De 0 (pointue comme une endive) à 1 (large comme une rose). */
  readonly blunt: number;
}

/**
 * Ajoute un pétale ou une feuille : une lame de trois sommets de large,
 * qui monte depuis `origin` en s'écartant de l'axe du repère.
 */
function addBlade(
  into: Blades,
  color: Color,
  origin: Vector3,
  { normal, binormal, axis }: Frame,
  rows: number,
  shape: BladeShape,
): void {
  const at = (reach: number, angle: number, rise: number) =>
    origin
      .clone()
      .addScaledVector(axis, rise)
      .addScaledVector(normal, reach * Math.cos(angle))
      .addScaledVector(binormal, reach * Math.sin(angle));
  const { length } = shape;
  const step = length / (rows - 1);
  let reach = shape.reach;
  let rise = shape.rise;
  const grid: Vector3[][] = [];
  for (let row = 0; row < rows; row++) {
    const u = row / (rows - 1);
    const angle = shape.azimuth + shape.twist * u;
    const width =
      shape.width *
      (0.22 * (1 - u) +
        0.85 * Math.max(0, Math.sin(Math.PI * u)) ** 0.8 +
        0.5 * shape.blunt * u ** 3);
    const side = normal
      .clone()
      .multiplyScalar(-Math.sin(angle))
      .addScaledVector(binormal, Math.cos(angle));
    grid.push(
      [-1, 0, 1].map((edge) => {
        const half = (edge * width) / 2;
        // Enroulée : elle épouse le bouton, un bord par-dessus la voisine.
        const around = Math.max(
          -2,
          Math.min(2, half / Math.max(reach, 0.04 * length, 1e-9)),
        );
        const wrapped = at(
          Math.max(reach, 0.02 * length) * (1 + 0.14 * edge),
          angle + around,
          rise,
        );
        // À plat : une lame, les bords un peu relevés.
        const flat = at(reach, angle, rise)
          .addScaledVector(side, half)
          .addScaledVector(axis, 0.16 * Math.abs(half));
        return wrapped.lerp(flat, shape.flat);
      }),
    );
    const bend =
      (lerp(shape.bendAtBase, shape.bendAtTip, (row + 0.5) / (rows - 1)) *
        Math.PI) /
      180;
    reach = Math.max(reach + step * Math.sin(bend), 0);
    rise += step * Math.cos(bend);
  }
  for (let row = 0; row + 1 < rows; row++) {
    for (let edge = 0; edge < 2; edge++) {
      const a = grid[row]![edge]!;
      const b = grid[row]![edge + 1]!;
      const c = grid[row + 1]![edge + 1]!;
      const d = grid[row + 1]![edge]!;
      paint(into, color, a, b, c);
      paint(into, color, a, c, d);
    }
  }
}
