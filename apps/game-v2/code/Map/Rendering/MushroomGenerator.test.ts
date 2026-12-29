import { Box3, Color, Vector3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import {
  MUSHROOM_GILLS_COLOR,
  MUSHROOM_SKIRT_COLOR,
  MUSHROOM_SPOT_COLOR,
  MUSHROOM_STEM_COLOR,
} from "./MapPalette";
import {
  createMushroomVariants,
  generateMushroom,
  MUSHROOM_HALF_REACH,
  MUSHROOM_STAGE_COUNT,
  MUSHROOM_TRIANGLE_BUDGET,
  MUSHROOM_VARIANT_COUNT,
  mushroomCapAge,
  mushroomStageOf,
  mushroomTwistOf,
  mushroomVariantOf,
} from "./MushroomGenerator";

const SEEDS = Array.from({ length: 12 }, (_, seed) => seed + 1);
/** Du bouton qui sort au champignon ouvert. */
const GROWTHS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
const MUSHROOMS = SEEDS.flatMap((seed) =>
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

/** Les couleurs que porte le corps d'un champignon, en texte. */
function bodyColorsOf(body: BufferGeometry): Set<string> {
  const colors = body.getAttribute("color");
  const seen = new Set<string>();
  for (let vertex = 0; vertex < colors.count; vertex++) {
    seen.add(
      new Color(
        colors.getX(vertex),
        colors.getY(vertex),
        colors.getZ(vertex),
      ).getHexString(),
    );
  }
  return seen;
}

const hexOf = (color: number) => new Color(color).getHexString();

describe("generateMushroom", () => {
  it("draws the same mushroom from the same seed and growth", () => {
    const first = generateMushroom(7, 0.6);
    const second = generateMushroom(7, 0.6);

    expect(positionsOf(second.cap)).toEqual(positionsOf(first.cap));
    expect(positionsOf(second.body)).toEqual(positionsOf(first.body));
  });

  it("draws another mushroom from another seed", () => {
    expect(positionsOf(generateMushroom(2).cap)).not.toEqual(
      positionsOf(generateMushroom(1).cap),
    );
  });

  it("is an open mushroom when its growth is not said, or past its end", () => {
    const open = positionsOf(generateMushroom(3, 1).cap);

    expect(positionsOf(generateMushroom(3).cap)).toEqual(open);
    expect(positionsOf(generateMushroom(3, 4).cap)).toEqual(open);
    expect(positionsOf(generateMushroom(3, -1).cap)).toEqual(
      positionsOf(generateMushroom(3, 0).cap),
    );
  });

  it.each(MUSHROOMS)(
    "stands on the ground, as tall as its box (seed %i, growth %f)",
    (seed, growth) => {
      const { cap, body } = generateMushroom(seed, growth);
      const { min, max } = boundsOf(cap, body);

      // Son pied est juste sous le sol : aucun jour entre lui et la dalle.
      expect(min.y).toBeLessThanOrEqual(0);
      expect(min.y).toBeGreaterThan(-0.25);
      // Le grand donne sa hauteur à la boîte ; ses petits restent dessous.
      expect(max.y).toBeCloseTo(1, 5);
      expect(Math.max(-min.x, max.x, -min.z, max.z)).toBeLessThanOrEqual(
        MUSHROOM_HALF_REACH + EPSILON,
      );
    },
  );

  it.each(MUSHROOMS)(
    "stays within its triangle budget (seed %i, growth %f)",
    (seed, growth) => {
      const { cap, body } = generateMushroom(seed, growth);

      expect(trianglesOf(cap) + trianglesOf(body)).toBeLessThanOrEqual(
        MUSHROOM_TRIANGLE_BUDGET,
      );
    },
  );

  it.each(SEEDS)("opens its cap as it grows (seed %i)", (seed) => {
    // Le grand chapeau vient en premier : une calotte de 8 pans, puis trois
    // bandes. Sa largeur rapportée à sa hauteur : une boule, puis une ombrelle.
    const flatnessAt = (growth: number) => {
      const positions = generateMushroom(seed, growth).cap.getAttribute(
        "position",
      );
      const box = new Box3();
      for (let vertex = 0; vertex < (8 + 3 * 16) * 3; vertex++) {
        box.expandByPoint(new Vector3().fromBufferAttribute(positions, vertex));
      }
      return (box.max.x - box.min.x) / (box.max.y - box.min.y);
    };
    const flatness = [0.125, 0.5, 1].map(flatnessAt);

    expect(flatness[0]).toBeLessThan(1.2);
    expect(flatness[1]).toBeGreaterThan(flatness[0]!);
    expect(flatness[2]).toBeGreaterThan(1.5 * flatness[0]!);
    expect(flatness[2]).toBeGreaterThan(flatness[1]!);
  });

  it.each(SEEDS)(
    "grows two little mushrooms beside it, one after the other (seed %i)",
    (seed) => {
      const caps = GROWTHS.map((growth) =>
        trianglesOf(generateMushroom(seed, growth).cap),
      );

      // Le chapeau ne fait que s'ajouter : le grand, puis chaque petit.
      expect([...caps].sort((a, b) => a - b)).toEqual(caps);
      expect(new Set(caps).size).toBe(3);
      // Les petits sortent à côté : le champignon s'élargit.
      const widthAt = (growth: number) => {
        const { cap, body } = generateMushroom(seed, growth);
        const { min, max } = boundsOf(cap, body);
        return Math.max(-min.x, max.x, -min.z, max.z);
      };
      expect(widthAt(1)).toBeGreaterThan(widthAt(0.25));
    },
  );

  it.each(SEEDS)(
    "colours its stem, skirt, gills and spots (seed %i)",
    (seed) => {
      const open = generateMushroom(seed);

      expect(open.body.getAttribute("color").count).toBe(
        open.body.getAttribute("position").count,
      );
      expect(bodyColorsOf(open.body)).toEqual(
        new Set(
          [
            MUSHROOM_STEM_COLOR,
            MUSHROOM_SKIRT_COLOR,
            MUSHROOM_GILLS_COLOR,
            MUSHROOM_SPOT_COLOR,
          ].map(hexOf),
        ),
      );
      // Fermé, il n'a pas encore de collerette.
      expect(bodyColorsOf(generateMushroom(seed, 0).body)).not.toContain(
        hexOf(MUSHROOM_SKIRT_COLOR),
      );
      // Le chapeau n'a pas de couleur à lui : il prend celle de la plante.
      expect(open.cap.getAttribute("color")).toBeUndefined();
    },
  );

  it.each(SEEDS)(
    "turns the top of its cap towards the sky (seed %i)",
    (seed) => {
      // Le grand chapeau vient en premier : ses premiers triangles sont sa
      // calotte, autour du sommet.
      const { cap } = generateMushroom(seed);
      const normals = cap.getAttribute("normal");
      for (let vertex = 0; vertex < 8 * 3; vertex += 3) {
        const normal = new Vector3().fromBufferAttribute(normals, vertex);
        expect(normal.y).toBeGreaterThan(0.5);
      }
    },
  );
});

describe("createMushroomVariants", () => {
  it("draws every variant at every stage, each one different", () => {
    const variants = createMushroomVariants();

    expect(variants).toHaveLength(MUSHROOM_VARIANT_COUNT);
    for (const stages of variants) {
      expect(stages).toHaveLength(MUSHROOM_STAGE_COUNT);
    }
    const drawn = variants
      .flat()
      .map(
        ({ cap, body }) =>
          `${positionsOf(cap).join()}|${positionsOf(body).join()}`,
      );
    expect(new Set(drawn).size).toBe(
      MUSHROOM_VARIANT_COUNT * MUSHROOM_STAGE_COUNT,
    );
  });

  it("ends each variant on its open mushroom, and starts it on its button", () => {
    createMushroomVariants().forEach((stages, variant) => {
      expect(positionsOf(stages[MUSHROOM_STAGE_COUNT - 1]!.cap)).toEqual(
        positionsOf(generateMushroom(variant + 1, 1).cap),
      );
      expect(positionsOf(stages[0]!.cap)).toEqual(
        positionsOf(generateMushroom(variant + 1, 0).cap),
      );
    });
  });
});

describe("mushroomStageOf", () => {
  it("goes from the first stage to the last with the growth", () => {
    expect(mushroomStageOf(0)).toBe(0);
    expect(mushroomStageOf(1)).toBe(MUSHROOM_STAGE_COUNT - 1);
    const stages = Array.from({ length: 101 }, (_, at) =>
      mushroomStageOf(at / 100),
    );
    expect([...stages].sort((a, b) => a - b)).toEqual(stages);
    expect(new Set(stages).size).toBe(MUSHROOM_STAGE_COUNT);
  });

  it("stays within the stages that exist, whatever the growth", () => {
    expect(mushroomStageOf(-3)).toBe(0);
    expect(mushroomStageOf(7)).toBe(MUSHROOM_STAGE_COUNT - 1);
  });
});

describe("mushroomCapAge", () => {
  it("is a pale button at first, and its own colour once open", () => {
    expect(mushroomCapAge(0)).toBe(0);
    expect(mushroomCapAge(1)).toBe(1);
    const ages = Array.from({ length: 21 }, (_, at) => mushroomCapAge(at / 20));
    expect([...ages].sort((a, b) => a - b)).toEqual(ages);
    expect(ages.some((age) => age > 0 && age < 1)).toBe(true);
  });
});

describe("mushroomVariantOf and mushroomTwistOf", () => {
  it("always give a tile the same mushroom, among those that exist", () => {
    const used = new Set<number>();
    for (let index = 0; index < 2000; index++) {
      const variant = mushroomVariantOf(index);
      expect(variant).toBeGreaterThanOrEqual(0);
      expect(variant).toBeLessThan(MUSHROOM_VARIANT_COUNT);
      expect(mushroomVariantOf(index)).toBe(variant);
      expect(mushroomTwistOf(index)).toEqual(mushroomTwistOf(index));
      used.add(variant);
    }
    expect(used.size).toBe(MUSHROOM_VARIANT_COUNT);
  });
});
