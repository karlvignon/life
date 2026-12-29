import { Box3, Color, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import {
  createFlowerVariants,
  FLOWER_HALF_SPREAD,
  FLOWER_STAGE_COUNT,
  FLOWER_TRIANGLE_BUDGET,
  FLOWER_VARIANT_COUNT,
  flowerPetalAge,
  flowerStageOf,
  flowerTwistOf,
  flowerVariantOf,
  generateFlower,
} from "./FlowerGenerator";
import {
  FLOWER_DARK_LEAF_COLOR,
  FLOWER_HEART_COLOR,
  FLOWER_LEAF_COLOR,
  FLOWER_SEPAL_COLOR,
  FLOWER_STEM_COLOR,
} from "./MapPalette";

const SEEDS = Array.from({ length: 12 }, (_, seed) => seed + 1);
/** Du petit bouton fermé à la fleur ouverte. */
const GROWTHS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
const FLOWERS = SEEDS.flatMap((seed) =>
  GROWTHS.map((growth) => [seed, growth] as const),
);
const EPSILON = 1e-5;

const positionsOf = (geometry: BufferGeometry) =>
  Array.from(geometry.getAttribute("position").array);

const trianglesOf = (geometry: BufferGeometry) =>
  geometry.getAttribute("position").count / 3;

function boundsOf(...geometries: BufferGeometry[]): Box3 {
  const box = new Box3();
  for (const geometry of geometries) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
  }
  return box;
}

/** Les couleurs que portent les sommets de cette géométrie, en texte. */
function colorsOf(geometry: BufferGeometry): Set<string> {
  const colors = geometry.getAttribute("color");
  const seen = new Set<string>();
  for (let vertex = 0; vertex < colors.count; vertex++) {
    seen.add(
      [colors.getX(vertex), colors.getY(vertex), colors.getZ(vertex)]
        .map((channel) => channel.toFixed(3))
        .join(),
    );
  }
  return seen;
}

const colorOf = (hex: number) => {
  const { r, g, b } = new Color(hex);
  return [r, g, b].map((channel) => channel.toFixed(3)).join();
};

describe("generateFlower", () => {
  it("draws the same flower from the same seed and growth", () => {
    const first = generateFlower(7, 0.6);
    const second = generateFlower(7, 0.6);

    expect(positionsOf(second.petals)).toEqual(positionsOf(first.petals));
    expect(positionsOf(second.body)).toEqual(positionsOf(first.body));
  });

  it("draws another flower from another seed", () => {
    expect(positionsOf(generateFlower(2).petals)).not.toEqual(
      positionsOf(generateFlower(1).petals),
    );
  });

  it("is an open flower when its growth is not said, or past its end", () => {
    const open = positionsOf(generateFlower(3, 1).petals);

    expect(positionsOf(generateFlower(3).petals)).toEqual(open);
    expect(positionsOf(generateFlower(3, 4).petals)).toEqual(open);
    expect(positionsOf(generateFlower(3, -1).petals)).toEqual(
      positionsOf(generateFlower(3, 0).petals),
    );
  });

  it.each(FLOWERS)(
    "stands on the ground and fits its box (seed %i, growth %f)",
    (seed, growth) => {
      const { petals, body } = generateFlower(seed, growth);
      const { min, max } = boundsOf(petals, body);
      const spread = Math.max(-min.x, max.x, -min.z, max.z);

      // Son pied est juste sous le sol : aucun jour entre lui et la dalle.
      expect(min.y).toBeLessThanOrEqual(0);
      expect(min.y).toBeGreaterThan(-0.25);
      expect(max.y).toBeLessThanOrEqual(1 + EPSILON);
      expect(spread).toBeLessThanOrEqual(FLOWER_HALF_SPREAD + EPSILON);
      // Elle remplit sa boîte : par sa hauteur ou par sa largeur.
      expect(Math.max(max.y, spread / FLOWER_HALF_SPREAD)).toBeCloseTo(1, 5);
    },
  );

  it.each(FLOWERS)(
    "stays within its triangle budget (seed %i, growth %f)",
    (seed, growth) => {
      const { petals, body } = generateFlower(seed, growth);

      expect(trianglesOf(petals) + trianglesOf(body)).toBeLessThanOrEqual(
        FLOWER_TRIANGLE_BUDGET,
      );
    },
  );

  it.each(SEEDS)("opens its petals as it grows (seed %i)", (seed) => {
    // Largeur des pétales rapportée à leur hauteur : une endive, puis une
    // rose.
    const flatness = [0.25, 0.75, 1].map((growth) => {
      const { min, max } = boundsOf(generateFlower(seed, growth).petals);
      return Math.max(max.x - min.x, max.z - min.z) / (max.y - min.y);
    });

    expect(flatness[0]).toBeLessThan(0.8);
    expect(flatness[1]).toBeGreaterThan(flatness[0]!);
    // Ouverte, ses pétales du dehors retombent : elle reste bien plus large
    // que haute.
    expect(flatness[2]).toBeGreaterThan(2 * flatness[0]!);
  });

  it.each(SEEDS)(
    "grows its leaves along the stem, one after the other (seed %i)",
    (seed) => {
      const bodies = GROWTHS.map((growth) =>
        trianglesOf(generateFlower(seed, growth).body),
      );
      const petals = GROWTHS.map((growth) =>
        trianglesOf(generateFlower(seed, growth).petals),
      );

      expect([...bodies].sort((a, b) => a - b)).toEqual(bodies);
      expect(new Set(bodies).size).toBe(4);
      // Tous les pétales sont là dès le bouton : ils ne font que s'ouvrir.
      expect(new Set(petals).size).toBe(1);
    },
  );

  it.each(SEEDS)(
    "colours its stem, sepals, leaves and heart, and shades its petals (seed %i)",
    (seed) => {
      const open = generateFlower(seed);

      expect(colorsOf(open.body)).toEqual(
        new Set(
          [
            FLOWER_STEM_COLOR,
            FLOWER_SEPAL_COLOR,
            FLOWER_LEAF_COLOR,
            FLOWER_DARK_LEAF_COLOR,
            FLOWER_HEART_COLOR,
          ].map(colorOf),
        ),
      );
      // Un petit bouton n'a pas encore de feuille.
      const bud = colorsOf(generateFlower(seed, 0).body);
      expect(bud).not.toContain(colorOf(FLOWER_LEAF_COLOR));
      expect(bud).not.toContain(colorOf(FLOWER_DARK_LEAF_COLOR));
      // Les pétales n'ont que des teintes : des gris, une par couche.
      const shades = [...colorsOf(open.petals)].map((shade) =>
        shade.split(","),
      );
      expect(shades).toHaveLength(3);
      for (const [red, green, blue] of shades) {
        expect(green).toBe(red);
        expect(blue).toBe(red);
      }
    },
  );
});

describe("createFlowerVariants", () => {
  it("draws every variant at every stage, each one different", () => {
    const variants = createFlowerVariants();

    expect(variants).toHaveLength(FLOWER_VARIANT_COUNT);
    for (const stages of variants) {
      expect(stages).toHaveLength(FLOWER_STAGE_COUNT);
    }
    const drawn = variants
      .flat()
      .map(
        ({ petals, body }) =>
          `${positionsOf(petals).join()}|${positionsOf(body).join()}`,
      );
    expect(new Set(drawn).size).toBe(FLOWER_VARIANT_COUNT * FLOWER_STAGE_COUNT);
  });

  it("ends each variant on its open flower, and starts it on its bud", () => {
    createFlowerVariants().forEach((stages, variant) => {
      expect(positionsOf(stages[FLOWER_STAGE_COUNT - 1]!.petals)).toEqual(
        positionsOf(generateFlower(variant + 1, 1).petals),
      );
      expect(positionsOf(stages[0]!.petals)).toEqual(
        positionsOf(generateFlower(variant + 1, 0).petals),
      );
    });
  });
});

describe("flowerStageOf", () => {
  it("goes from the first stage to the last with the growth", () => {
    expect(flowerStageOf(0)).toBe(0);
    expect(flowerStageOf(1)).toBe(FLOWER_STAGE_COUNT - 1);
    const stages = Array.from({ length: 101 }, (_, at) =>
      flowerStageOf(at / 100),
    );
    expect([...stages].sort((a, b) => a - b)).toEqual(stages);
    expect(new Set(stages).size).toBe(FLOWER_STAGE_COUNT);
  });

  it("stays within the stages that exist, whatever the growth", () => {
    expect(flowerStageOf(-3)).toBe(0);
    expect(flowerStageOf(7)).toBe(FLOWER_STAGE_COUNT - 1);
  });
});

describe("flowerPetalAge", () => {
  it("is a pale bud at first, and its own colour once open", () => {
    expect(flowerPetalAge(0)).toBe(0);
    expect(flowerPetalAge(1)).toBe(1);
    const ages = Array.from({ length: 21 }, (_, at) => flowerPetalAge(at / 20));
    expect([...ages].sort((a, b) => a - b)).toEqual(ages);
    expect(ages.some((age) => age > 0 && age < 1)).toBe(true);
  });
});

describe("flowerVariantOf and flowerTwistOf", () => {
  it("always give a tile the same flower, among those that exist", () => {
    const used = new Set<number>();
    for (let index = 0; index < 2000; index++) {
      const variant = flowerVariantOf(index);
      expect(variant).toBeGreaterThanOrEqual(0);
      expect(variant).toBeLessThan(FLOWER_VARIANT_COUNT);
      expect(flowerVariantOf(index)).toBe(variant);
      expect(flowerTwistOf(index)).toEqual(flowerTwistOf(index));
      used.add(variant);
    }
    expect(used.size).toBe(FLOWER_VARIANT_COUNT);
  });
});
