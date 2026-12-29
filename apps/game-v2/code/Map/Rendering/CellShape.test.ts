import { describe, expect, it } from "vitest";
import {
  BEHAVIOR_BADGE_RISE,
  BEHAVIOR_BADGE_SIZE,
  behaviorBadgePlaces,
  behaviorBadgeScale,
  fixtureShape,
  flowerHeight,
  LIFE_BAR_HEIGHT,
  MAXIMUM_BEHAVIOR_BADGES,
  lifeBarAltitude,
  mushroomHeight,
  treeHeight,
  plantSide,
  SCORE_GLYPH_HEIGHT,
  SCORE_GLYPH_WIDTH,
  scoreLabelAltitude,
  scoreLabelScale,
  SLAB_GAP,
  SLAB_THICKNESS,
} from "./CellShape";

const CELL_SIZE = 16;
/** De la naissance à l'âge adulte. */
const GROWTH = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];

describe("plantSide", () => {
  it("grows with the plant, from a visible seed to its adult size", () => {
    const sides = GROWTH.map((ratio) => plantSide(CELL_SIZE, ratio));

    expect(sides[0]).toBeGreaterThan(0);
    for (let index = 1; index < sides.length; index++) {
      expect(sides[index]).toBeGreaterThan(sides[index - 1]!);
    }
  });

  it("stays between the seed and the adult, whatever the growth it is given", () => {
    expect(plantSide(CELL_SIZE, -0.5)).toBe(plantSide(CELL_SIZE, 0));
    expect(plantSide(CELL_SIZE, 1.5)).toBe(plantSide(CELL_SIZE, 1));
  });

  it("leaves an adult plant inside its slab", () => {
    const slabWidth = CELL_SIZE * (1 - 2 * SLAB_GAP);

    expect(plantSide(CELL_SIZE, 1)).toBeLessThan(slabWidth);
  });

  it("is proportional to the size of a cell", () => {
    for (const ratio of GROWTH) {
      expect(plantSide(CELL_SIZE, ratio)).toBeCloseTo(
        CELL_SIZE * plantSide(1, ratio),
        9,
      );
    }
  });
});

describe("fixtureShape", () => {
  it("makes a sacred tree taller and wider than a starting point", () => {
    const spawn = fixtureShape("spawn", CELL_SIZE);
    const tree = fixtureShape("sacred-tree", CELL_SIZE);

    expect(tree.height).toBeGreaterThan(spawn.height);
    expect(tree.radius).toBeGreaterThan(spawn.radius);
  });

  it("keeps the foot of a fixture inside its cell", () => {
    for (const kind of ["spawn", "sacred-tree"] as const) {
      const { radius, height } = fixtureShape(kind, CELL_SIZE);

      expect(radius).toBeGreaterThan(0);
      expect(height).toBeGreaterThan(0);
      expect(radius * 2).toBeLessThan(CELL_SIZE);
    }
  });

  it("is proportional to the size of a cell", () => {
    for (const kind of ["spawn", "sacred-tree"] as const) {
      const unit = fixtureShape(kind, 1);

      expect(fixtureShape(kind, CELL_SIZE)).toEqual({
        radius: unit.radius * CELL_SIZE,
        height: unit.height * CELL_SIZE,
      });
    }
  });
});

describe("lifeBarAltitude", () => {
  it("puts the whole life bar above the cube, at every age", () => {
    for (const ratio of GROWTH) {
      const barBottom =
        lifeBarAltitude(CELL_SIZE, ratio) - (LIFE_BAR_HEIGHT * CELL_SIZE) / 2;

      expect(barBottom).toBeGreaterThan(plantSide(CELL_SIZE, ratio));
    }
  });

  it("rises as the plant grows", () => {
    expect(lifeBarAltitude(CELL_SIZE, 1)).toBeGreaterThan(
      lifeBarAltitude(CELL_SIZE, 0),
    );
  });

  it("is proportional to the size of a cell", () => {
    for (const ratio of GROWTH) {
      expect(lifeBarAltitude(CELL_SIZE, ratio)).toBeCloseTo(
        CELL_SIZE * lifeBarAltitude(1, ratio),
        9,
      );
    }
  });
});

describe("treeHeight", () => {
  it("grows with the tree, up to more than a tile", () => {
    const heights = [0, 0.25, 0.5, 0.75, 1].map((ratio) =>
      treeHeight(CELL_SIZE, ratio),
    );

    expect(heights[0]).toBeGreaterThan(0);
    expect([...heights].sort((a, b) => a - b)).toEqual(heights);
    expect(new Set(heights).size).toBe(heights.length);
    expect(heights[heights.length - 1]).toBeGreaterThan(CELL_SIZE);
  });

  it("never goes past its birth or adult height", () => {
    expect(treeHeight(CELL_SIZE, -1)).toBe(treeHeight(CELL_SIZE, 0));
    expect(treeHeight(CELL_SIZE, 2)).toBe(treeHeight(CELL_SIZE, 1));
  });

  it("follows the size of a tile and the stature of the tree", () => {
    expect(treeHeight(CELL_SIZE, 0.5)).toBeCloseTo(
      CELL_SIZE * treeHeight(1, 0.5),
    );
    expect(treeHeight(CELL_SIZE, 0.5, 1.1)).toBeCloseTo(
      1.1 * treeHeight(CELL_SIZE, 0.5),
    );
  });

  it("carries the life bar above the tree", () => {
    const height = treeHeight(CELL_SIZE, 1);

    expect(
      lifeBarAltitude(CELL_SIZE, 1, height) - (LIFE_BAR_HEIGHT * CELL_SIZE) / 2,
    ).toBeGreaterThan(height);
    expect(lifeBarAltitude(CELL_SIZE, 1, height)).toBeGreaterThan(
      lifeBarAltitude(CELL_SIZE, 1),
    );
  });
});

describe("mushroomHeight", () => {
  it("grows with the mushroom, and stays lower than a tree", () => {
    const heights = [0, 0.25, 0.5, 0.75, 1].map((ratio) =>
      mushroomHeight(CELL_SIZE, ratio),
    );

    expect(heights[0]).toBeGreaterThan(0);
    expect([...heights].sort((a, b) => a - b)).toEqual(heights);
    expect(new Set(heights).size).toBe(heights.length);
    expect(heights[heights.length - 1]).toBeLessThan(treeHeight(CELL_SIZE, 1));
    expect(heights[heights.length - 1]).toBeLessThan(CELL_SIZE);
  });

  it("never goes past its birth or adult height", () => {
    expect(mushroomHeight(CELL_SIZE, -1)).toBe(mushroomHeight(CELL_SIZE, 0));
    expect(mushroomHeight(CELL_SIZE, 2)).toBe(mushroomHeight(CELL_SIZE, 1));
  });

  it("follows the size of a tile and the stature of the mushroom", () => {
    expect(mushroomHeight(CELL_SIZE, 0.5)).toBeCloseTo(
      CELL_SIZE * mushroomHeight(1, 0.5),
    );
    expect(mushroomHeight(CELL_SIZE, 0.5, 1.1)).toBeCloseTo(
      1.1 * mushroomHeight(CELL_SIZE, 0.5),
    );
  });
});

describe("flowerHeight", () => {
  it("grows with the flower, between a mushroom and a tree", () => {
    const heights = [0, 0.25, 0.5, 0.75, 1].map((ratio) =>
      flowerHeight(CELL_SIZE, ratio),
    );

    expect(heights[0]).toBeGreaterThan(0);
    expect([...heights].sort((a, b) => a - b)).toEqual(heights);
    expect(new Set(heights).size).toBe(heights.length);
    expect(heights[heights.length - 1]).toBeLessThan(treeHeight(CELL_SIZE, 1));
    expect(heights[heights.length - 1]).toBeGreaterThan(
      mushroomHeight(CELL_SIZE, 1),
    );
  });

  it("never goes past its birth or adult height", () => {
    expect(flowerHeight(CELL_SIZE, -1)).toBe(flowerHeight(CELL_SIZE, 0));
    expect(flowerHeight(CELL_SIZE, 2)).toBe(flowerHeight(CELL_SIZE, 1));
  });

  it("follows the size of a tile and the stature of the flower", () => {
    expect(flowerHeight(CELL_SIZE, 0.5)).toBeCloseTo(
      CELL_SIZE * flowerHeight(1, 0.5),
    );
    expect(flowerHeight(CELL_SIZE, 0.5, 1.1)).toBeCloseTo(
      1.1 * flowerHeight(CELL_SIZE, 0.5),
    );
  });
});

describe("slab settings", () => {
  it("leaves a slab between its joints, with some thickness", () => {
    expect(SLAB_THICKNESS).toBeGreaterThan(0);
    expect(SLAB_GAP).toBeGreaterThanOrEqual(0);
    expect(SLAB_GAP * 2).toBeLessThan(1);
  });
});

describe("score labels", () => {
  it("sit at the heart of an adult plant, under its life bar", () => {
    const altitude = scoreLabelAltitude(CELL_SIZE);

    expect(altitude).toBeCloseTo(plantSide(CELL_SIZE, 1) / 2);
    expect(altitude + (SCORE_GLYPH_HEIGHT * CELL_SIZE) / 2).toBeLessThan(
      lifeBarAltitude(CELL_SIZE, 1) - (LIFE_BAR_HEIGHT * CELL_SIZE) / 2,
    );
  });

  it("scale with the cell", () => {
    expect(scoreLabelAltitude(CELL_SIZE * 2)).toBeCloseTo(
      scoreLabelAltitude(CELL_SIZE) * 2,
    );
  });

  it("keep their characters as tall and narrow as the font draws them", () => {
    expect(SCORE_GLYPH_HEIGHT).toBeGreaterThan(0);
    expect(SCORE_GLYPH_WIDTH).toBeGreaterThan(0);
    expect(SCORE_GLYPH_WIDTH).toBeLessThan(SCORE_GLYPH_HEIGHT);
  });

  it("are written at full size as long as they fit on a cell", () => {
    expect(scoreLabelScale(1)).toBe(1);
    expect(scoreLabelScale(2)).toBe(1);
    expect(2 * SCORE_GLYPH_WIDTH).toBeLessThanOrEqual(1);
  });

  it("shrink, never grow, as they get longer, and never wider than a cell", () => {
    let previous = 1;
    for (let characters = 1; characters <= 12; characters += 1) {
      const scale = scoreLabelScale(characters);
      expect(scale).toBeGreaterThan(0);
      expect(scale).toBeLessThanOrEqual(previous);
      expect(characters * SCORE_GLYPH_WIDTH * scale).toBeLessThanOrEqual(1);
      previous = scale;
    }
    expect(previous).toBeLessThan(1);
  });

  it("treat an empty score as a single character", () => {
    expect(scoreLabelScale(0)).toBe(scoreLabelScale(1));
  });
});

describe("behavior badges", () => {
  const counts = Array.from(
    { length: MAXIMUM_BEHAVIOR_BADGES },
    (_, index) => index + 1,
  );

  it("stand above the life bar, without touching it", () => {
    expect(BEHAVIOR_BADGE_RISE - BEHAVIOR_BADGE_SIZE / 2).toBeGreaterThan(
      LIFE_BAR_HEIGHT / 2,
    );
  });

  it.each(counts)(
    "keep a row of %i centred on its cell and inside it",
    (count) => {
      const places = behaviorBadgePlaces(count);
      const size = BEHAVIOR_BADGE_SIZE * behaviorBadgeScale(count);

      expect(places).toHaveLength(count);
      expect(places.reduce((sum, place) => sum + place, 0)).toBeCloseTo(0);
      for (let rank = 1; rank < count; rank += 1) {
        expect(places[rank]! - places[rank - 1]!).toBeGreaterThan(size);
      }
      expect(places[count - 1]! - places[0]! + size).toBeLessThanOrEqual(1);
    },
  );

  it("only shrink when they no longer fit", () => {
    expect(behaviorBadgeScale(0)).toBe(1);
    expect(behaviorBadgeScale(1)).toBe(1);
    expect(behaviorBadgeScale(MAXIMUM_BEHAVIOR_BADGES)).toBeLessThan(1);
  });
});
