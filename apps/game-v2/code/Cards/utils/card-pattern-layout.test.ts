import { describe, expect, it } from "vitest";
import type { CardPatternViewData } from "@/client/code/Cards/Utilities/presentCard";
import { literal } from "@/client/code/Core/I18n/Message";
import { layoutCardPattern, PATTERN_MIN_ROWS } from "./card-pattern-layout";

const ASPECT_RATIO = 2;
const GREEN = 0x33aa55;

function pattern(
  gridKind: CardPatternViewData["gridKind"],
  width: number,
  height: number,
  cells: CardPatternViewData["cells"] = [],
  annotations: CardPatternViewData["annotations"] = [],
): CardPatternViewData {
  return {
    gridKind,
    bounds: { width, height },
    cells,
    cellCount: cells.length,
    annotations,
  };
}

/** Rectangle qui contient tous les sommets des cases dessinées. */
function drawnBounds(points: ReadonlyArray<string>) {
  const coordinates = points.flatMap((polygon) =>
    polygon.split(" ").map((point) => point.split(",").map(Number)),
  );
  const xs = coordinates.map(([x]) => x!);
  const ys = coordinates.map(([, y]) => y!);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

describe.each(["square", "hex"] as const)("layoutCardPattern (%s)", (kind) => {
  it("draws every cell of the frame, filled or empty", () => {
    const layout = layoutCardPattern(
      pattern(kind, 3, 2, [{ x: 1, y: 0, color: GREEN }]),
      ASPECT_RATIO,
    );

    expect(layout.cells).toHaveLength(6);
    expect(layout.cells.filter(({ color }) => color !== null)).toHaveLength(1);
    // Les cases sont listées ligne par ligne : (1, 0) est la deuxième.
    expect(layout.cells[1]!.color).toBe(GREEN);
  });

  it("gives each cell the outline of the grid", () => {
    const layout = layoutCardPattern(pattern(kind, 1, 1), ASPECT_RATIO);
    const corners = layout.cells[0]!.points.split(" ");

    expect(corners).toHaveLength(kind === "square" ? 4 : 6);
  });

  it("keeps the whole pattern inside the frame, centred", () => {
    const layout = layoutCardPattern(pattern(kind, 7, 5), ASPECT_RATIO);
    const { viewBox } = layout;
    const drawn = drawnBounds(layout.cells.map(({ points }) => points));

    expect(drawn.left).toBeGreaterThanOrEqual(viewBox.x);
    expect(drawn.right).toBeLessThanOrEqual(viewBox.x + viewBox.width);
    expect(drawn.top).toBeGreaterThanOrEqual(viewBox.y);
    expect(drawn.bottom).toBeLessThanOrEqual(viewBox.y + viewBox.height);
    expect((drawn.left + drawn.right) / 2).toBeCloseTo(
      viewBox.x + viewBox.width / 2,
    );
    expect((drawn.top + drawn.bottom) / 2).toBeCloseTo(
      viewBox.y + viewBox.height / 2,
    );
  });

  it("gives the frame the shape of its display box", () => {
    for (const [width, height] of [
      [1, 1],
      [12, 2],
      [2, 9],
    ] as const) {
      const { viewBox } = layoutCardPattern(
        pattern(kind, width, height),
        ASPECT_RATIO,
      );

      expect(viewBox.width / viewBox.height).toBeCloseTo(ASPECT_RATIO);
    }
  });

  it("does not blow a small pattern up to the size of the frame", () => {
    const { viewBox } = layoutCardPattern(pattern(kind, 1, 1), ASPECT_RATIO);

    expect(viewBox.height).toBe(PATTERN_MIN_ROWS);
  });

  it("puts an annotation at the centre of its cell", () => {
    const label = literal("1");
    const powers = [
      {
        id: "poison",
        label: literal("Poison"),
        display: { icon: "skull", color: GREEN },
      } as const,
    ];
    const layout = layoutCardPattern(
      pattern(kind, 2, 2, [], [{ x: 1, y: 1, label, powers }]),
      ASPECT_RATIO,
    );
    // La case (1, 1) est la dernière des quatre.
    const cell = drawnBounds([layout.cells[3]!.points]);

    expect(layout.annotations).toHaveLength(1);
    expect(layout.annotations[0]!.label).toBe(label);
    expect(layout.annotations[0]!.powers).toBe(powers);
    expect(layout.annotations[0]!.x).toBeCloseTo((cell.left + cell.right) / 2);
    expect(layout.annotations[0]!.y).toBeCloseTo((cell.top + cell.bottom) / 2);
  });
});
