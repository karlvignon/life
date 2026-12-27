import { Box3, type Object3D } from "three";
import { describe, expect, it } from "vitest";
import { createMapDisplay } from "@/client/code/Core/Display/createMapDisplay";
import { PICKUP_KINDS } from "@/shared/content/loots";
import { GRID_KINDS } from "@/shared/content/map/mapGrid";
import { PickupsRenderer } from "./Pickups.renderer";

const CELL_SIZE = 2;

/** Ce qui flotte d'un pickup : sa sphère et son halo. */
const bodyOf = (pickup: Object3D) => pickup.children[0]!;

describe.each(GRID_KINDS)("pickups on a %s grid", (gridKind) => {
  const display = createMapDisplay(gridKind, CELL_SIZE);
  const pickups = PICKUP_KINDS.map((kind, index) => ({
    x: 2 + index,
    y: 3,
    kind,
  }));

  it("draws one over the centre of each tile, clear of the ground", () => {
    const renderer = new PickupsRenderer(display);

    renderer.sync({ pickups });

    const drawn = renderer.object.children;
    expect(drawn).toHaveLength(pickups.length);
    pickups.forEach(({ x, y }, index) => {
      const center = display.cellCenter(x, y);
      expect(drawn[index]!.position.x).toBeCloseTo(center.x);
      expect(drawn[index]!.position.z).toBeCloseTo(center.y);
    });
    // À tout moment de son flottement.
    for (let frame = 0; frame < 200; frame += 1) {
      renderer.advance(20);
      renderer.object.updateMatrixWorld(true);
      for (const pickup of drawn) {
        expect(new Box3().setFromObject(bodyOf(pickup)).min.y).toBeGreaterThan(
          0,
        );
      }
    }
    renderer.destroy();
  });

  it("floats as time passes, and only then", () => {
    const renderer = new PickupsRenderer(display);
    renderer.sync({ pickups });
    const height = () => bodyOf(renderer.object.children[0]!).position.y;
    const before = height();

    renderer.advance(0);
    expect(height()).toBe(before);
    renderer.advance(400);
    expect(height()).not.toBe(before);
    renderer.destroy();
  });

  it("marks on the ground the kind to surround, and forgets what is gone", () => {
    const renderer = new PickupsRenderer(display);
    renderer.sync({ pickups });

    pickups.forEach(({ kind }, index) => {
      expect(renderer.object.children[index]!.children).toHaveLength(
        kind === "surround" ? 2 : 1,
      );
    });
    renderer.sync({ pickups: [] });
    expect(renderer.object.children).toEqual([]);
    renderer.destroy();
  });
});
