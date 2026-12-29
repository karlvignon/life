import { Box3, Vector3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import {
  createTreeVariants,
  generateTree,
  TREE_HALF_SPREAD,
  TREE_STAGE_COUNT,
  TREE_TRIANGLE_BUDGET,
  TREE_VARIANT_COUNT,
  treeBarkAge,
  treeStageOf,
  treeTwistOf,
  treeVariantOf,
} from "./TreeGenerator";

const SEEDS = Array.from({ length: 12 }, (_, seed) => seed + 1);
/** De la pousse qui sort à l'arbre adulte. */
const GROWTHS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
const TREES = SEEDS.flatMap((seed) =>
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

describe("generateTree", () => {
  it("draws the same tree from the same seed and growth", () => {
    const first = generateTree(7, 0.6);
    const second = generateTree(7, 0.6);

    expect(positionsOf(second.trunk)).toEqual(positionsOf(first.trunk));
    expect(positionsOf(second.foliage)).toEqual(positionsOf(first.foliage));
  });

  it("draws another tree from another seed", () => {
    expect(positionsOf(generateTree(2).foliage)).not.toEqual(
      positionsOf(generateTree(1).foliage),
    );
  });

  it("is an adult tree when its growth is not said, or past its end", () => {
    const adult = positionsOf(generateTree(3, 1).foliage);

    expect(positionsOf(generateTree(3).foliage)).toEqual(adult);
    expect(positionsOf(generateTree(3, 4).foliage)).toEqual(adult);
    expect(positionsOf(generateTree(3, -1).trunk)).toEqual(
      positionsOf(generateTree(3, 0).trunk),
    );
  });

  it.each(TREES)(
    "stands on the ground and fits its box (seed %i, growth %f)",
    (seed, growth) => {
      const { trunk, foliage } = generateTree(seed, growth);
      const { min, max } = boundsOf(trunk, foliage);
      const spread = Math.max(-min.x, max.x, -min.z, max.z);

      // Son pied est juste sous le sol : aucun jour entre lui et la dalle.
      expect(min.y).toBeLessThanOrEqual(0);
      expect(min.y).toBeGreaterThan(-0.25);
      expect(max.y).toBeLessThanOrEqual(1 + EPSILON);
      expect(spread).toBeLessThanOrEqual(TREE_HALF_SPREAD + EPSILON);
      // Il remplit sa boîte : par le haut, ou par le côté.
      expect(Math.max(max.y, spread / TREE_HALF_SPREAD)).toBeCloseTo(1, 5);
    },
  );

  it.each(TREES)(
    "stays within its triangle budget (seed %i, growth %f)",
    (seed, growth) => {
      const { trunk, foliage } = generateTree(seed, growth);

      expect(trianglesOf(trunk) + trianglesOf(foliage)).toBeLessThanOrEqual(
        TREE_TRIANGLE_BUDGET,
      );
    },
  );

  it.each(SEEDS)("gains branches and foliage as it grows (seed %i)", (seed) => {
    const sizes = GROWTHS.map((growth) => {
      const { trunk, foliage } = generateTree(seed, growth);
      return { wood: trianglesOf(trunk), leaves: trianglesOf(foliage) };
    });
    const woods = sizes.map(({ wood }) => wood);

    // Le bois ne fait que s'ajouter : le tronc, puis chaque branche.
    expect([...woods].sort((a, b) => a - b)).toEqual(woods);
    expect(woods[woods.length - 1]).toBeGreaterThan(woods[0]!);
    // Adulte, il a toutes ses touffes : neuf icosaèdres.
    expect(sizes[sizes.length - 1]!.leaves).toBe(9 * 20);
    // Jeune, il n'a que ses premières feuilles.
    expect(sizes[0]!.leaves).toBeGreaterThan(0);
    expect(sizes[0]!.leaves).toBeLessThan(20);
  });

  it.each(SEEDS)("shades each tuft of an adult tree (seed %i)", (seed) => {
    const { foliage } = generateTree(seed);
    const shades = foliage.getAttribute("color");

    expect(shades.count).toBe(foliage.getAttribute("position").count);
    const values = new Set<number>();
    for (let vertex = 0; vertex < shades.count; vertex++) {
      // Un gris : il nuance la couleur de l'arbre sans la changer.
      expect(shades.getY(vertex)).toBe(shades.getX(vertex));
      expect(shades.getZ(vertex)).toBe(shades.getX(vertex));
      values.add(shades.getX(vertex));
    }
    // Trois teintes, de part et d'autre de la couleur de l'arbre.
    expect(values.size).toBe(3);
    expect(Math.min(...values)).toBeLessThan(1);
    expect(Math.max(...values)).toBeGreaterThan(1);
  });

  it.each(SEEDS)("turns every face of its tufts outwards (seed %i)", (seed) => {
    const { foliage } = generateTree(seed);
    const positions = foliage.getAttribute("position");
    const normals = foliage.getAttribute("normal");
    // Vingt faces par touffe : chacune regarde loin du cœur de la sienne.
    for (let first = 0; first < positions.count; first += 60) {
      const heart = new Vector3();
      for (let vertex = first; vertex < first + 60; vertex++) {
        heart.add(new Vector3().fromBufferAttribute(positions, vertex));
      }
      heart.divideScalar(60);
      for (let vertex = first; vertex < first + 60; vertex += 3) {
        const corner = new Vector3().fromBufferAttribute(positions, vertex);
        const normal = new Vector3().fromBufferAttribute(normals, vertex);
        expect(normal.dot(corner.sub(heart))).toBeGreaterThan(0);
      }
    }
  });

  it.each(TREES)(
    "turns the foot of its trunk outwards (seed %i, growth %f)",
    (seed, growth) => {
      const { trunk } = generateTree(seed, growth);
      const positions = trunk.getAttribute("position");
      const normals = trunk.getAttribute("normal");
      // Le premier anneau : ses faces regardent loin de l'axe du pied.
      const foot = new Vector3();
      const faces = 10;
      for (let vertex = 0; vertex < faces * 3; vertex++) {
        foot.add(new Vector3().fromBufferAttribute(positions, vertex));
      }
      foot.divideScalar(faces * 3);
      for (let vertex = 0; vertex < faces * 3; vertex += 3) {
        const centre = new Vector3();
        for (let corner = vertex; corner < vertex + 3; corner++) {
          centre.add(new Vector3().fromBufferAttribute(positions, corner));
        }
        const out = centre.divideScalar(3).sub(foot);
        const normal = new Vector3().fromBufferAttribute(normals, vertex);
        expect(normal.x * out.x + normal.z * out.z).toBeGreaterThan(0);
      }
    },
  );
});

describe("createTreeVariants", () => {
  it("draws every variant at every stage, each one different", () => {
    const variants = createTreeVariants();

    expect(variants).toHaveLength(TREE_VARIANT_COUNT);
    for (const stages of variants) {
      expect(stages).toHaveLength(TREE_STAGE_COUNT);
    }
    const drawn = variants
      .flat()
      .map(
        ({ trunk, foliage }) =>
          `${positionsOf(trunk).join()}|${positionsOf(foliage).join()}`,
      );
    expect(new Set(drawn).size).toBe(TREE_VARIANT_COUNT * TREE_STAGE_COUNT);
  });

  it("ends each variant on its adult tree, and starts it on its sprout", () => {
    createTreeVariants().forEach((stages, variant) => {
      expect(positionsOf(stages[TREE_STAGE_COUNT - 1]!.foliage)).toEqual(
        positionsOf(generateTree(variant + 1, 1).foliage),
      );
      expect(positionsOf(stages[0]!.trunk)).toEqual(
        positionsOf(generateTree(variant + 1, 0).trunk),
      );
    });
  });
});

describe("treeStageOf", () => {
  it("goes from the first stage to the last with the growth", () => {
    expect(treeStageOf(0)).toBe(0);
    expect(treeStageOf(1)).toBe(TREE_STAGE_COUNT - 1);
    const stages = Array.from({ length: 101 }, (_, at) =>
      treeStageOf(at / 100),
    );
    expect([...stages].sort((a, b) => a - b)).toEqual(stages);
    expect(new Set(stages).size).toBe(TREE_STAGE_COUNT);
  });

  it("stays within the stages that exist, whatever the growth", () => {
    expect(treeStageOf(-3)).toBe(0);
    expect(treeStageOf(7)).toBe(TREE_STAGE_COUNT - 1);
  });
});

describe("treeBarkAge", () => {
  it("is green wood for a sprout, and bark for a grown tree", () => {
    expect(treeBarkAge(0)).toBe(0);
    expect(treeBarkAge(1)).toBe(1);
    const ages = Array.from({ length: 21 }, (_, at) => treeBarkAge(at / 20));
    expect([...ages].sort((a, b) => a - b)).toEqual(ages);
    expect(ages.some((age) => age > 0 && age < 1)).toBe(true);
  });
});

describe("treeVariantOf", () => {
  it("always gives a tile the same variant, among those that exist", () => {
    for (let index = 0; index < 500; index++) {
      const variant = treeVariantOf(index);
      expect(Number.isInteger(variant)).toBe(true);
      expect(variant).toBeGreaterThanOrEqual(0);
      expect(variant).toBeLessThan(TREE_VARIANT_COUNT);
      expect(treeVariantOf(index)).toBe(variant);
    }
  });

  it("uses every variant across a map", () => {
    const used = new Set(
      Array.from({ length: 10_000 }, (_, index) => treeVariantOf(index)),
    );

    expect(used.size).toBe(TREE_VARIANT_COUNT);
  });
});

describe("treeTwistOf", () => {
  it("always turns and sizes the tree of a tile the same way", () => {
    expect(treeTwistOf(42)).toEqual(treeTwistOf(42));
  });

  it("turns trees every way, and keeps their size close to the average", () => {
    const twists = Array.from({ length: 2000 }, (_, index) =>
      treeTwistOf(index),
    );
    const angles = twists.map(({ angle }) => angle);
    const statures = twists.map(({ stature }) => stature);

    expect(Math.min(...angles)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...angles)).toBeLessThan(Math.PI * 2);
    expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(6);
    expect(Math.min(...statures)).toBeGreaterThan(0.85);
    expect(Math.max(...statures)).toBeLessThan(1.15);
    expect(Math.max(...statures) - Math.min(...statures)).toBeGreaterThan(0.2);
  });
});
