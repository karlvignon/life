import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BEHAVIOR_ICON_IDS } from "@/shared/content/behaviorDisplay";
import { toCssColor } from "@/game-v2/code/Core/utils/css-color";
import { BEHAVIOR_ICONS, BehaviorIcon, BehaviorIconRow } from "./behavior-icon";

const DISPLAYS = BEHAVIOR_ICON_IDS.slice(0, 3).map((icon, rank) => ({
  icon,
  color: 0x102030 * (rank + 1),
}));

describe("behavior icons", () => {
  it("draws a different icon for every name of the content", () => {
    const drawings = BEHAVIOR_ICON_IDS.map((icon) => {
      const Icon = BEHAVIOR_ICONS[icon];
      return renderToStaticMarkup(<Icon />);
    });

    expect(drawings.every((svg) => svg.startsWith("<svg"))).toBe(true);
    expect(new Set(drawings).size).toBe(BEHAVIOR_ICON_IDS.length);
  });

  it("puts the icon on the color of its behavior", () => {
    const [display] = DISPLAYS;
    const html = renderToStaticMarkup(<BehaviorIcon display={display!} />);

    expect(html).toContain(toCssColor(display!.color));
    expect(html).toContain("<svg");
  });

  it("keeps a row centred, and inside the width it is given", () => {
    const [x, maximumWidth] = [2, 0.9];
    const html = renderToStaticMarkup(
      <BehaviorIconRow
        displays={DISPLAYS}
        x={x}
        y={1}
        size={0.5}
        maximumWidth={maximumWidth}
      />,
    );
    const discs = [...html.matchAll(/<circle cx="([^"]+)" cy="1" r="([^"]+)"/g)]
      .map(([, cx, r]) => ({ cx: Number(cx), r: Number(r) }))
      .slice(0, DISPLAYS.length);

    expect(discs).toHaveLength(DISPLAYS.length);
    const left = Math.min(...discs.map(({ cx, r }) => cx - r));
    const right = Math.max(...discs.map(({ cx, r }) => cx + r));
    expect((left + right) / 2).toBeCloseTo(x);
    expect(right - left).toBeCloseTo(maximumWidth);
  });
});
