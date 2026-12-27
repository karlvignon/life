import { Text } from "pixi.js";
import { describe, expect, it } from "vitest";
import { createMapDisplay } from "../../Core/Display/createMapDisplay";
import { formatReproductibilityScore } from "./ReproductibilityMap.renderer";
import { ReproductibilityMapRenderer } from "./ReproductibilityMap.renderer";

describe("ReproductibilityMapRenderer", () => {
  it("formats integer and decimal scores compactly", () => {
    expect(formatReproductibilityScore(10)).toBe("10");
    expect(formatReproductibilityScore(8.125)).toBe("8.13");
    expect(formatReproductibilityScore(-1.5)).toBe("-1.5");
  });

  it("synchronizes labels with the current living-cell scores", () => {
    const view = new ReproductibilityMapRenderer(
      createMapDisplay("square", 16),
    );

    view.sync({
      livingCells: [
        { x: 1, y: 1, score: 10 },
        { x: 2, y: 1, score: 9 },
      ],
    });

    expect(view.children.filter((child) => child instanceof Text)).toHaveLength(
      2,
    );
    expect(
      view.children
        .filter((child): child is Text => child instanceof Text)
        .map((label) => label.text),
    ).toEqual(["10", "9"]);

    view.sync({ livingCells: [{ x: 1, y: 1, score: 8 }] });

    const labels = view.children.filter(
      (child): child is Text => child instanceof Text,
    );
    expect(labels).toHaveLength(1);
    expect(labels[0].text).toBe("8");

    view.destroy();
  });

  it("writes each score at the centre of its cell, whatever the shape of the cells", () => {
    for (const kind of ["square", "hex"] as const) {
      const display = createMapDisplay(kind, 16);
      const view = new ReproductibilityMapRenderer(display);

      view.sync({ livingCells: [{ x: 2, y: 3, score: 4 }] });

      const [label] = view.children.filter(
        (child): child is Text => child instanceof Text,
      );
      const center = display.cellCenter(2, 3);
      expect(label!.position.x).toBeCloseTo(center.x);
      expect(label!.position.y).toBeCloseTo(center.y);

      view.destroy();
    }
  });
});
