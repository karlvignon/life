import { describe, expect, it } from "vitest";
import { toBehaviorInstance } from "@/shared/content/behaviorInstances";
import { getCardPower, HEAL_RANGE } from "@/shared/content/cards/CardPower";
import {
  rangeOffsets,
  scaleOffset,
  type CellOffset,
} from "@/shared/content/map/grid";
import { GRID_KINDS, gridShapeOf } from "@/shared/content/map/mapGrid";
import { RED_TEAM_ID } from "@/shared/content/roster";
import { gridOf } from "./board/board";
import {
  createTestEngine,
  lifeAt,
  RED_PLAYER,
  spawnCells,
  stepOnce,
} from "./Testing/fixtures";

/**
 * Le pouvoir Heal, joué pour de vrai sur chaque type de grille : à son
 * rythme, il soigne toute cellule à sa portée, à qui qu'elle soit.
 */

const SIZE = 2 * HEAL_RANGE + 7;
const CENTER = { x: Math.floor(SIZE / 2), y: Math.floor(SIZE / 2) };
const FULL_LIFE = 100;

describe.each(GRID_KINDS)("the Heal power on a map of %s cells", (gridKind) => {
  const { behavior } = getCardPower("heal", gridKind)!;
  if (behavior.kind !== "lifecycle.effects") throw new Error("kind");
  const { every, effects } = behavior.onCycle!;
  const [heal] = effects;
  if (heal?.type !== "heal") throw new Error("effect");
  const { amount } = heal;
  const hurt = FULL_LIFE - 3 * amount;
  const shape = gridShapeOf(gridKind);
  const [above, side] = shape.adjacentOffsets as [CellOffset, CellOffset];

  /** Un soigneur blessé au centre, et ces cellules autour de lui. */
  function setup(
    cells: ReadonlyArray<{
      readonly offset: CellOffset;
      readonly life?: number;
      readonly enemy?: boolean;
    }>,
  ) {
    const engine = createTestEngine({ size: SIZE, map: { gridKind } });
    const at = (offset: CellOffset) =>
      gridOf(engine.state.board).translate(CENTER, offset);
    // Inertes : ni naissance ni mort ne vient troubler le compte.
    spawnCells(engine, [
      {
        ...CENTER,
        essenceId: "static",
        life: hurt,
        behaviors: [toBehaviorInstance(behavior)],
      },
      ...cells.map(({ offset, life = hurt, enemy }) => ({
        ...at(offset),
        essenceId: "static",
        life,
        ...(enemy && { playerId: RED_PLAYER, teamId: RED_TEAM_ID }),
      })),
    ]);
    const cycles = (count: number) => {
      for (let cycle = 0; cycle < count; cycle++) stepOnce(engine);
    };
    const lifeOf = (offset: CellOffset) => {
      const { x, y } = at(offset);
      return lifeAt(engine, x, y);
    };
    return { cycles, lifeOf };
  }

  it("heals allies and enemies up to its range, not beyond, and not its carrier", () => {
    const near = above;
    const edge = scaleOffset(side, HEAL_RANGE);
    const beyond = scaleOffset(side, HEAL_RANGE + 1);
    const { cycles, lifeOf } = setup([
      { offset: near, enemy: true },
      { offset: edge },
      { offset: beyond },
    ]);

    cycles(every);

    expect(lifeOf(near)).toBe(hurt + amount);
    expect(lifeOf(edge)).toBe(hurt + amount);
    expect(lifeOf(beyond)).toBe(hurt);
    expect(lifeOf({ x: 0, y: 0 })).toBe(hurt);
  });

  it("reaches every cell around it, whatever the direction", () => {
    const around = rangeOffsets(shape, HEAL_RANGE);
    const { cycles, lifeOf } = setup(around.map((offset) => ({ offset })));

    cycles(every);

    for (const offset of around) {
      expect(lifeOf(offset), `${offset.x},${offset.y}`).toBe(hurt + amount);
    }
  });

  it("heals once per period, and never above the maximum life", () => {
    const almostFull = scaleOffset(above, 2);
    const { cycles, lifeOf } = setup([
      { offset: above },
      { offset: almostFull, life: FULL_LIFE - 1 },
    ]);

    cycles(every - 1);
    expect(lifeOf(above)).toBe(hurt);
    cycles(1);
    expect(lifeOf(above)).toBe(hurt + amount);
    expect(lifeOf(almostFull)).toBe(FULL_LIFE);
    cycles(every - 1);
    expect(lifeOf(above)).toBe(hurt + amount);
    cycles(1);
    expect(lifeOf(above)).toBe(hurt + 2 * amount);
  });
});
