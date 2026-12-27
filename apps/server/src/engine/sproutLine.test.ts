import { describe, expect, it } from "vitest";
import { projectCard } from "@/shared/content/cards/CardPlacement";
import { MUSHROOM_SPROUT_CARD } from "@/shared/content/cards/Mushroom/mushroom-sprout.card";
import type { CellOffset, GridRotation } from "@/shared/content/map/grid";
import { GRID_KINDS, gridShapeOf } from "@/shared/content/map/mapGrid";
import { cellAt, gridOf } from "./board/board";
import { matchContent } from "./content";
import {
  BLUE_PLAYER,
  createTestEngine,
  stepOnce,
  stepWithoutCycle,
} from "./Testing/fixtures";

/**
 * La carte Sprout, jouée pour de vrai sur chaque type de grille : sa paire de
 * pousses avance d'une case par cycle, droit devant, dans toutes les
 * orientations de la grille. C'est la même règle des deux côtés
 * (`mushroom-sprout-birth`) ; seul le motif de la carte est propre à sa
 * grille.
 */

const SPAWN = "fixture:spawn";
const SPROUT = MUSHROOM_SPROUT_CARD.id;
const SPROUT_ESSENCE = "mushroom-sprout";
/** Assez grande pour que la pousse avance sans toucher le bord. */
const SIZE = 25;
const CYCLES = 6;

const same = (left: CellOffset, right: CellOffset) =>
  left.x === right.x && left.y === right.y;

describe.each(GRID_KINDS)("a Sprout card on a map of %s cells", (gridKind) => {
  const shape = gridShapeOf(gridKind);

  it.each([...shape.rotations])(
    "grows one cell per cycle, straight ahead, when played turned by %i°",
    (rotation) => {
      const engine = createTestEngine({
        size: SIZE,
        initialHand: [SPAWN, SPROUT],
        map: { gridKind },
        cardRules: { staminaCostsDisabled: true },
      });
      const { board } = engine.state;
      const grid = gridOf(board);
      const middle = Math.floor(SIZE / 2);
      expect(
        stepWithoutCycle(engine, [
          {
            type: "playCard",
            playerId: BLUE_PLAYER,
            commandId: "spawn",
            cardId: SPAWN,
            x: middle,
            y: middle,
            rotation: 0,
          },
        ]).rejections,
      ).toEqual([]);
      const fixture = [...board.cells.values()][0]!;
      const forward = grid.rotateOffset(shape.forward, rotation);
      // La pousse part de devant la Fixture et s'en éloigne : la queue de la
      // paire est la case devant elle, la tête celle d'après.
      const tail = grid.translate(fixture, forward);
      const head = grid.translate(tail, forward);
      const card = matchContent(engine.state).cards.getCard(SPROUT)!;
      const around: CellOffset[] = [];
      grid.forEachIndexWithinRange(fixture.x, fixture.y, 6, (index) =>
        around.push(grid.positionOf(index)),
      );
      const origin = around.find((candidate) => {
        const cells = projectCard(grid, card, candidate, rotation).cells;
        return [tail, head].every((wanted) =>
          cells.some((cell) => same(cell, wanted)),
        );
      });
      expect(origin, "an origin that lays the pair in front").toBeDefined();

      expect(
        stepWithoutCycle(engine, [
          {
            type: "playCard",
            playerId: BLUE_PLAYER,
            commandId: "sprout",
            cardId: SPROUT,
            ...origin!,
            rotation: rotation as GridRotation,
          },
        ]).rejections,
      ).toEqual([]);
      const sprouts = () =>
        [...board.cells.values()].filter(
          ({ essenceId }) => essenceId === SPROUT_ESSENCE,
        );
      expect(sprouts()).toHaveLength(2);

      let front = head;
      for (let cycle = 1; cycle <= CYCLES; cycle += 1) {
        front = grid.translate(front, forward);
        expect(cellAt(board, front.x, front.y)).toBeUndefined();

        stepOnce(engine);

        expect(cellAt(board, front.x, front.y)).toMatchObject({
          essenceId: SPROUT_ESSENCE,
          rotationDegrees: rotation,
        });
        // Une seule naissance par cycle : la ligne ne s'élargit pas.
        expect(sprouts()).toHaveLength(2 + cycle);
      }
    },
  );
});
