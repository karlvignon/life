import {
  Color,
  Mesh,
  ShaderMaterial,
  Texture,
  type InstancedBufferGeometry,
} from "three";
import { describe, expect, it, vi } from "vitest";
import {
  BEHAVIOR_ICON_IDS,
  type BehaviorDisplay,
} from "@/shared/content/behaviorDisplay";
import { BehaviorBadges } from "./BehaviorBadges";
import { behaviorIconIndexOf } from "./BehaviorIconAtlas";
import {
  BEHAVIOR_BADGE_SIZE,
  behaviorBadgePlaces,
  behaviorBadgeScale,
  MAXIMUM_BEHAVIOR_BADGES,
} from "./CellShape";

const CELL_SIZE = 2;
const DISPLAYS: ReadonlyArray<BehaviorDisplay> = BEHAVIOR_ICON_IDS.map(
  (icon, rank) => ({ icon, color: 0x112233 + rank * 0x100000 }),
);
const [A, B, C] = DISPLAYS as [
  BehaviorDisplay,
  BehaviorDisplay,
  BehaviorDisplay,
];
const anchorOf = (cellIndex: number) => ({ x: cellIndex, y: 1, z: 7 });

function setup() {
  const badges = new BehaviorBadges(CELL_SIZE);
  const mesh = badges.object as Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** Les pastilles dessinées d'une plante, de gauche à droite. */
  const drawnAt = (cellIndex: number) => {
    const { geometry } = mesh;
    const [anchors, badge, tints] = ["anchor", "badge", "tint"].map((name) =>
      geometry.getAttribute(name),
    );
    return Array.from({ length: geometry.instanceCount }, (_, slot) => ({
      cell: anchors!.getX(slot),
      icon: badge!.getX(slot),
      place: badge!.getY(slot),
      size: badge!.getZ(slot),
      color: new Color(
        tints!.getX(slot),
        tints!.getY(slot),
        tints!.getZ(slot),
      ).getHex(),
    }))
      .filter(({ cell }) => cell === cellIndex)
      .sort((left, right) => left.place - right.place);
  };
  const shownAt = (cellIndex: number) =>
    drawnAt(cellIndex).map(({ icon, color }) => ({
      icon: BEHAVIOR_ICON_IDS[icon],
      color,
    }));
  return { badges, mesh, drawnAt, shownAt };
}

describe("BehaviorBadges", () => {
  it("draws one badge per behavior, in order, over the bar of its plant", () => {
    const { badges, drawnAt } = setup();

    badges.write(4, anchorOf(4), [B, A]);

    expect(badges.count).toBe(2);
    const drawn = drawnAt(4);
    expect(drawn.map(({ icon }) => icon)).toEqual(
      [B, A].map(({ icon }) => behaviorIconIndexOf(icon)),
    );
    expect(drawn.map(({ color }) => color)).toEqual([B.color, A.color]);
    behaviorBadgePlaces(2).forEach((place, rank) => {
      expect(drawn[rank]!.place).toBeCloseTo(place * CELL_SIZE);
      expect(drawn[rank]!.size).toBeCloseTo(
        BEHAVIOR_BADGE_SIZE * behaviorBadgeScale(2) * CELL_SIZE,
      );
    });
  });

  it("stops at the number of badges a cell can show", () => {
    const { badges, shownAt } = setup();

    badges.write(0, anchorOf(0), DISPLAYS);

    expect(shownAt(0)).toEqual(DISPLAYS.slice(0, MAXIMUM_BEHAVIOR_BADGES));
  });

  it("replaces the badges of a plant written again, fewer or more", () => {
    const { badges, shownAt } = setup();
    badges.write(1, anchorOf(1), [A, B, C]);
    badges.write(2, anchorOf(2), [C]);

    badges.write(1, anchorOf(1), [B]);
    expect(shownAt(1)).toEqual([B]);
    expect(shownAt(2)).toEqual([C]);

    badges.write(1, anchorOf(1), [C, A]);
    expect(shownAt(1)).toEqual([C, A]);
    expect(badges.count).toBe(3);
  });

  it("releases the badges of one plant and leaves the others as they were", () => {
    const { badges, shownAt } = setup();
    badges.write(1, anchorOf(1), [A, B]);
    badges.write(2, anchorOf(2), [B, C]);
    badges.write(3, anchorOf(3), [C]);

    badges.release(1);
    badges.release(9);

    expect(shownAt(1)).toEqual([]);
    expect(shownAt(2)).toEqual([B, C]);
    expect(shownAt(3)).toEqual([C]);

    badges.clear();
    expect(badges.count).toBe(0);
    expect(shownAt(2)).toEqual([]);
  });

  it("grows with the map, keeping the badges already drawn", () => {
    const { badges, shownAt, mesh } = setup();
    const plants = 400;
    for (let cell = 0; cell < plants; cell += 1) {
      badges.write(cell, anchorOf(cell), [A, B]);
    }

    expect(mesh.geometry.instanceCount).toBe(2 * plants);
    for (const cell of [0, 127, 128, plants - 1]) {
      expect(shownAt(cell)).toEqual([A, B]);
    }
  });

  it("takes its icons when they are ready, and gives them back at the end", () => {
    const { badges, mesh } = setup();
    const { uniforms } = mesh.material;
    const atlas = new Texture();
    const late = new Texture();
    const disposed = vi.fn();
    atlas.addEventListener("dispose", () => disposed("atlas"));
    late.addEventListener("dispose", () => disposed("late"));
    expect(uniforms.hasAtlas!.value).toBe(false);

    badges.setAtlas(atlas);
    expect(uniforms.hasAtlas!.value).toBe(true);
    expect(uniforms.atlas!.value).toBe(atlas);

    badges.destroy();
    expect(disposed.mock.calls).toEqual([["atlas"]]);
    // Des icônes arrivées après la partie ne restent pas en mémoire.
    badges.setAtlas(late);
    expect(disposed.mock.calls).toEqual([["atlas"], ["late"]]);
  });
});
