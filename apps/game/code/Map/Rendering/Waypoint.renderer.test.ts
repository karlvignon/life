import { describe, expect, it } from "vitest";
import { GRID_KINDS } from "@/shared/content/map/mapGrid";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import { pathBounds } from "@/client/code/Core/Display/MapDisplay";
import { WaypointRenderer } from "./Waypoint.renderer";

const CELL_SIZE = 16;

describe.each(GRID_KINDS)("WaypointRenderer, %s cells", (kind) => {
  const display = createMapDisplay(kind, CELL_SIZE);

  it("draws the waypoint centred on its tile, inside the tile", () => {
    const view = new WaypointRenderer(display);

    // Ligne impaire : décalée d'une demi-case sur une carte hexagonale.
    view.sync({ x: 2, y: 3, color: 0xff0000 });

    const center = display.cellCenter(2, 3);
    const tile = pathBounds(display.cellOutline(2, 3));
    const bounds = view.getLocalBounds();
    expect(bounds.x + bounds.width / 2).toBeCloseTo(center.x);
    expect(bounds.y + bounds.height / 2).toBeCloseTo(center.y);
    expect(bounds.width).toBeGreaterThan(CELL_SIZE / 2);
    expect(bounds.width).toBeLessThanOrEqual(tile.width);
    expect(bounds.height).toBeLessThanOrEqual(tile.height);

    view.destroy();
  });

  it("follows the waypoint when it moves, and draws nothing once it is gone", () => {
    const view = new WaypointRenderer(display);
    view.sync({ x: 0, y: 0, color: 0xff0000 });

    view.sync({ x: 4, y: 1, color: 0xff0000 });
    const center = display.cellCenter(4, 1);
    const bounds = view.getLocalBounds();
    expect(bounds.x + bounds.width / 2).toBeCloseTo(center.x);
    expect(bounds.y + bounds.height / 2).toBeCloseTo(center.y);

    view.sync(null);
    expect(view.getLocalBounds().width).toBe(0);

    view.destroy();
  });

  it("never catches the pointer: a click goes to the tile under it", () => {
    expect(new WaypointRenderer(display).eventMode).toBe("none");
  });
});
