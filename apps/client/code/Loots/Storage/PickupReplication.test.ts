import { describe, expect, it } from "vitest";
import type { PickupKind } from "@/shared/content/loots";
import { World } from "../../Core/ECS/World";
import { installMapResources } from "../../Map/main";
import { installLootsState } from "../main";
import {
  emptyPickupsExtraction,
  PickupsExtractionResource,
  PickupsResource,
} from "../Resources/Pickups.resource";
import { PickupsExtractionSystem } from "../Systems/PickupsExtraction.system";
import type { PickupRecord } from "../Types/Pickup.type";
import { applyPickupChanges, restorePickups } from "./PickupReplication";

const WIDTH = 6;
const HEIGHT = 4;

const pickup = (
  x: number,
  y: number,
  kind: PickupKind = "stepOn",
): PickupRecord => ({ x, y, kind });

function setup() {
  const world = new World();
  installMapResources(world, WIDTH, HEIGHT);
  installLootsState(world);
  world.resources.add(PickupsExtractionResource, emptyPickupsExtraction());
  const pickups = world.resources.get(PickupsResource);
  const extraction = world.resources.get(PickupsExtractionResource);
  const extract = () => {
    new PickupsExtractionSystem().execute({
      world,
    } as Parameters<PickupsExtractionSystem["execute"]>[0]);
    return extraction.snapshot;
  };
  return { world, pickups, extract };
}

describe("pickup replication", () => {
  it("replaces every pickup of the replica with the ones it receives", () => {
    const { world, pickups, extract } = setup();
    restorePickups(world, [pickup(1, 0), pickup(2, 3)]);
    extract();

    restorePickups(world, [pickup(5, 1, "surround")]);

    expect([...pickups.byIndex]).toEqual([
      [1 * WIDTH + 5, pickup(5, 1, "surround")],
    ]);
    expect(extract().pickups).toEqual([pickup(5, 1, "surround")]);
  });

  it("applies the pickups that appear and disappear", () => {
    const { world, extract } = setup();
    restorePickups(world, [pickup(1, 0), pickup(2, 3)]);
    extract();

    applyPickupChanges(world, {
      upserts: [pickup(0, 1, "surround")],
      removed: [1],
    });

    expect(extract().pickups).toEqual([pickup(2, 3), pickup(0, 1, "surround")]);
  });

  it("has nothing to redraw when nothing changes", () => {
    const { world, extract } = setup();
    restorePickups(world, []);
    restorePickups(world, [pickup(1, 0)]);
    const shown = extract();

    applyPickupChanges(world, { upserts: [], removed: [] });
    // Une case qui n'en portait pas : rien n'a disparu.
    applyPickupChanges(world, { upserts: [], removed: [3 * WIDTH + 3] });

    expect(extract()).toBe(shown);
  });
});
