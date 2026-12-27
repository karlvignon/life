import { describe, expect, it } from "vitest";
import { World } from "../../Core/ECS/World";
import { installMapResources } from "../Resources/installMapResources";
import { SporesResource } from "../Resources/Spores.resource";
import type { SporeRecord } from "../Types/Spore.type";
import { applySporeChanges, restoreSpores } from "./SporeReplication";

const WIDTH = 6;
const HEIGHT = 4;

function spore(x: number, y: number, teamId = "blue"): SporeRecord {
  return { x, y, playerId: `player-of-${teamId}`, teamId };
}

function setup() {
  const world = new World();
  installMapResources(world, WIDTH, HEIGHT);
  const spores = world.resources.get(SporesResource);
  const shown = () => [...spores.byIndex.entries()];
  return { world, spores, shown };
}

describe("spore replication", () => {
  it("replaces every spore of the replica with the ones it receives", () => {
    const { world, spores, shown } = setup();
    restoreSpores(world, [spore(1, 0), spore(2, 3)]);
    const revision = spores.revision;

    restoreSpores(world, [spore(5, 1, "red")]);

    expect(shown()).toEqual([[1 * WIDTH + 5, spore(5, 1, "red")]]);
    expect(spores.revision).toBeGreaterThan(revision);
  });

  it("applies the spores that appear, change team or disappear", () => {
    const { world, spores, shown } = setup();
    restoreSpores(world, [spore(1, 0), spore(2, 3)]);
    const revision = spores.revision;

    applySporeChanges(world, {
      upserts: [spore(2, 3, "red"), spore(0, 1)],
      removed: [1],
    });

    expect(shown()).toEqual([
      [3 * WIDTH + 2, spore(2, 3, "red")],
      [1 * WIDTH + 0, spore(0, 1)],
    ]);
    expect(spores.revision).toBeGreaterThan(revision);
  });

  it("leaves the revision alone when nothing changes: nothing to redraw", () => {
    const { world, spores } = setup();
    restoreSpores(world, []);
    expect(spores.revision).toBe(0);

    restoreSpores(world, [spore(1, 0)]);
    const revision = spores.revision;
    applySporeChanges(world, { upserts: [], removed: [] });
    // Une case qui n'en portait pas : rien n'a disparu.
    applySporeChanges(world, { upserts: [], removed: [3 * WIDTH + 3] });

    expect(spores.revision).toBe(revision);
  });
});
