import { describe, expect, it } from "vitest";
import {
  BIRTH_SHAPE_IDS,
  birthShapeBehaviorId,
  birthShapeForm,
  layoutBirthShape,
} from "./birthShapes";
import { CARD_DEFINITIONS } from "./cards/Card.catalog";
import type { CardDefinition } from "./cards/Card.type";
import { cardPattern } from "./cards/CardPattern";
import { cardPatternOf, isCardPlayableOn } from "./cards/CardPatterns";
import { cardPowersOf, getCardPower } from "./cards/CardPower";
import { cellCost } from "./cards/CardCost";
import { createCustomCard, customCardIssues } from "./cards/CustomCard";
import { MUSHROOM_SPROUT_CARD } from "./cards/Mushroom/mushroom-sprout.card";
import { builtinBehaviorsOf } from "./catalogs/builtinBehaviors";
import type { CellOffset, GridKind } from "./map/grid";
import { GRID_KINDS, gridShapeOf } from "./map/mapGrid";
import { createMatchContent } from "./matchContent";
import {
  SPORE_DROP_RANGE,
  SPORE_TRAIL_RANGE,
  sporeDropOffsetsOf,
  sporeGerminationNeighborsOf,
  sporeTrailOffsetsOf,
} from "./spores";

/**
 * Le contenu qui vise des cases est écrit une fois par type de grille. Ces
 * tests vérifient ce que les deux versions ont en commun, puis ce que la
 * version hexagonale a de propre.
 */

const keys = (offsets: ReadonlyArray<CellOffset>) =>
  offsets.map(({ x, y }) => `${x},${y}`).sort();

/** Tous les décalages qu'un comportement nomme, où qu'ils soient. */
function offsetsIn(value: unknown): CellOffset[] {
  if (Array.isArray(value)) return value.flatMap(offsetsIn);
  if (typeof value !== "object" || value === null) return [];
  const record = value as Record<string, unknown>;
  const own =
    typeof record.x === "number" && typeof record.y === "number"
      ? [{ x: record.x, y: record.y }]
      : [];
  return [...own, ...Object.values(record).flatMap(offsetsIn)];
}

describe.each(GRID_KINDS)("content written for a %s grid", (gridKind) => {
  const shape = gridShapeOf(gridKind);
  const content = createMatchContent({}, [], gridKind);

  it("resolves its catalogs, and says which grid they are for", () => {
    expect(content.gridKind).toBe(gridKind);
    expect(content.cards.gridKind).toBe(gridKind);
    expect(content.cards.cards.length).toBeGreaterThan(0);
  });

  it("never counts more neighbours than a cell has", () => {
    for (const definition of content.behaviors.values()) {
      if (definition.kind !== "evolution.life-like") continue;
      for (const count of [
        ...definition.birthNeighborCounts,
        ...definition.survivalNeighborCounts,
      ]) {
        expect(count).toBeLessThanOrEqual(shape.neighborOffsets.length);
      }
    }
  });

  it("draws every birth shape with neighbours of the cell to be born", () => {
    const neighbors = keys(shape.neighborOffsets);
    for (const shapeId of BIRTH_SHAPE_IDS) {
      const { offsets, label, parentsText } = birthShapeForm(shapeId, gridKind);
      expect(label).not.toBe("");
      expect(parentsText).toContain(String(offsets.length));
      for (const key of keys(offsets)) expect(neighbors).toContain(key);
      expect(
        content.behaviors.get(birthShapeBehaviorId(shapeId)),
      ).toMatchObject({ kind: "evolution.pattern-birth", offsets });
      // Le motif de la carte de naissance : un parent par décalage.
      const layout = layoutBirthShape(shapeId, gridKind);
      expect(layout.parents).toHaveLength(offsets.length);
      for (const parent of layout.parents) {
        expect(parent.x).toBeGreaterThanOrEqual(0);
        expect(parent.y).toBeGreaterThanOrEqual(0);
        expect(parent.x).toBeLessThan(layout.width);
        expect(parent.y).toBeLessThan(layout.height);
      }
    }
  });

  it("splits the ring of neighbours between the cross and the diagonal", () => {
    const of = (shapeId: "cross" | "diagonal" | "ring") =>
      keys(birthShapeForm(shapeId, gridKind).offsets);
    expect(of("ring")).toEqual(keys(shape.neighborOffsets));
    expect([...of("cross"), ...of("diagonal")].sort()).toEqual(of("ring"));
  });

  it("aims every power at cells around its own, under the same ids on every grid", () => {
    const powers = cardPowersOf(gridKind);
    const square = cardPowersOf("square");
    expect(
      powers.map(({ id, label, glyph, familyIds, behavior }) => ({
        id,
        label,
        glyph,
        familyIds,
        behaviorId: behavior.id,
        display: behavior.display,
        kind: behavior.kind,
      })),
    ).toEqual(
      square.map(({ id, label, glyph, familyIds, behavior }) => ({
        id,
        label,
        glyph,
        familyIds,
        behaviorId: behavior.id,
        display: behavior.display,
        kind: behavior.kind,
      })),
    );
    for (const { id, behavior } of powers) {
      // La partie applique la version de sa grille, pas celle d'une carte.
      expect(content.behaviors.get(behavior.id)).toEqual(behavior);
      expect(getCardPower(id, gridKind)!.behavior).toBe(behavior);
    }
  });

  it("hits all the neighbours with the powers that say so, and says how many", () => {
    const count = shape.neighborOffsets.length;
    for (const powerId of [
      "poison",
      "explosive",
      "vitality",
      "guardian",
      "silencer",
    ]) {
      const { behavior, rulesText } = getCardPower(powerId, gridKind)!;
      expect(keys(offsetsIn(behavior))).toEqual(keys(shape.neighborOffsets));
      expect(rulesText).toContain(`${count} `);
    }
    const duplication = getCardPower("duplication", gridKind)!;
    expect(keys(offsetsIn(duplication.behavior))).toEqual(
      keys(shape.adjacentOffsets),
    );
    expect(duplication.rulesText).toContain(
      `${shape.adjacentOffsets.length} DuplicationFlora`,
    );
  });

  it("drops spores along an arm per adjacent cell, and a trail straight ahead", () => {
    const drop = sporeDropOffsetsOf(gridKind);
    expect(drop).toHaveLength(shape.adjacentOffsets.length * SPORE_DROP_RANGE);
    expect(new Set(keys(drop)).size).toBe(drop.length);
    expect(Math.max(...drop.map((offset) => shape.offsetLength(offset)))).toBe(
      SPORE_DROP_RANGE,
    );
    expect(
      keys(drop.filter((offset) => shape.offsetLength(offset) === 1)),
    ).toEqual(keys(shape.adjacentOffsets));

    const trail = sporeTrailOffsetsOf(gridKind);
    expect(trail[0]).toEqual(shape.forward);
    expect(trail.map((offset) => shape.offsetLength(offset))).toEqual(
      Array.from({ length: SPORE_TRAIL_RANGE }, (_, step) => step + 1),
    );
    expect(sporeGerminationNeighborsOf(gridKind)).toBe(shape.adjacentOffsets);
  });

  it("heals the cell in front, framed by the carrier and two mushrooms next to it", () => {
    const { behavior } = getCardPower("heal", gridKind)!;
    if (behavior.kind !== "lifecycle.formation-heal") throw new Error("kind");
    expect(behavior.target).toEqual(shape.forward);
    expect(behavior.requiredNeighbors).toHaveLength(2);
    for (const required of behavior.requiredNeighbors) {
      // Chacun touche la cellule soignée, sans être elle ni le porteur.
      expect(
        shape.offsetLength({
          x: required.x - behavior.target.x,
          y: required.y - behavior.target.y,
        }),
      ).toBe(1);
      expect(shape.offsetLength(required)).toBeGreaterThan(0);
    }
  });

  it("names the healed cell after the direction in front of its carrier", () => {
    const { x, y } = shape.forward;
    // Sur une grille hexagonale, une rangée vers le haut décale d'une demi-case.
    const across = gridKind === "hex" ? x + y / 2 : x;
    const direction = `${y < 0 ? "N" : "S"}${across > 0 ? "E" : across < 0 ? "O" : ""}`;

    expect(getCardPower("heal", gridKind)!.rulesText).toContain(
      `la cellule ${direction} encadrée`,
    );
  });

  it("grows a sprout from two parents lined up behind the cell to be born", () => {
    const sprout = builtinBehaviorsOf(gridKind).find(
      ({ id }) => id === "mushroom-sprout-birth",
    )!;
    if (sprout.kind !== "evolution.pattern-birth") throw new Error("kind");
    expect(sprout.offsets).toEqual([
      { x: -shape.forward.x + 0, y: -shape.forward.y + 0 },
      { x: -2 * shape.forward.x + 0, y: -2 * shape.forward.y + 0 },
    ]);
  });

  it("draws the Sprout card as two sprouts in a row, facing the free cell in front of them", () => {
    const pattern = cardPatternOf(MUSHROOM_SPROUT_CARD, gridKind)!;
    expect(pattern.cells.map(({ essenceId }) => essenceId)).toEqual([
      "mushroom-sprout",
      "mushroom-sprout",
    ]);
    const [first, second] = pattern.cells as [CellOffset, CellOffset];
    const ahead = (cell: CellOffset) => ({
      x: cell.x + shape.forward.x,
      y: cell.y + shape.forward.y,
    });
    // La paire est alignée sur le devant de la grille : sans cela la règle
    // de la pousse (deux parents derrière la case à naître) ne la prolonge pas.
    const head = [first, second].find((cell) =>
      [first, second].some(
        (other) => keys([ahead(other)])[0] === keys([cell])[0],
      ),
    );
    expect(head, "one sprout right in front of the other").toBeDefined();
    const born = ahead(head!);
    expect(born.x).toBeGreaterThanOrEqual(0);
    expect(born.x).toBeLessThan(pattern.width);
    expect(born.y).toBeGreaterThanOrEqual(0);
    expect(born.y).toBeLessThan(pattern.height);
  });

  it("only moves a turning mushroom to cells next to it", () => {
    const sequence = content.behaviors.get("turning-mushroom-sequence");
    if (sequence.kind !== "cell.relative-sequence") throw new Error("kind");
    expect(sequence.offsets).toHaveLength(4);
    for (const offset of sequence.offsets) {
      expect(keys(shape.adjacentOffsets)).toContain(keys([offset])[0]);
    }
  });

  it("keeps out the cards that have no pattern for this grid", () => {
    for (const definition of CARD_DEFINITIONS) {
      const playable = isCardPlayableOn(definition, gridKind);
      expect(content.unplayableCardIds.has(definition.id)).toBe(!playable);
      if (!playable)
        expect(content.cards.getCard(definition.id)).toBeUndefined();
    }
    // Les cartes de départ se jouent sur toute grille.
    for (const card of CARD_DEFINITIONS.filter((card) => card.inStartingHand)) {
      expect(content.cards.getCard(card.id)).toBeDefined();
    }
  });

  it("writes the rule text of a card for this grid", () => {
    for (const card of content.cards.cards) {
      expect(card.rulesText).not.toBe("");
      expect(card.rulesText).not.toContain("[object");
    }
    expect(content.cards.getCard("flora:poison-flora")!.rulesText).toBe(
      getCardPower("poison", gridKind)!.rulesText,
    );
  });
});

describe("content written for a hex grid", () => {
  const hex = createMatchContent({}, [], "hex");
  const square = createMatchContent({}, [], "square");

  it("counts six neighbours where the square grid counts eight", () => {
    expect(getCardPower("poison", "hex")!.rulesText).toContain(
      "aux 6 cellules voisines",
    );
    expect(getCardPower("poison", "square")!.rulesText).toContain(
      "aux 8 cellules voisines",
    );
    expect(hex.cards.getCard("flora:cell")!.rulesText).toContain("6 alliées");
    expect(square.cards.getCard("flora:cell")!.rulesText).toContain(
      "8 alliées",
    );
  });

  it("has its own rule of life: born with 2 neighbours, alive with 3 or 4", () => {
    expect(hex.behaviors.get("conway-b3-s23")).toMatchObject({
      birthNeighborCounts: [2],
      survivalNeighborCounts: [3, 4],
    });
    expect(square.behaviors.get("conway-b3-s23")).toMatchObject({
      birthNeighborCounts: [3],
      survivalNeighborCounts: [2, 3],
    });
  });

  it("refuses a rule that counts more neighbours than a hexagon has", () => {
    const eight = {
      id: "too-many",
      kind: "cell.passive",
      inheritableScore: 0,
    } as const;
    expect(() => createMatchContent({}, [eight], "hex")).not.toThrow();
    // Les règles carrées (jusqu'à 8 voisines) ne passent pas telles quelles.
    const squareRules = builtinBehaviorsOf("square").filter(
      ({ kind }) => kind === "evolution.life-like",
    );
    expect(
      squareRules.some(
        (rule) =>
          rule.kind === "evolution.life-like" &&
          [...rule.birthNeighborCounts, ...rule.survivalNeighborCounts].some(
            (count) => count > 6,
          ),
      ),
    ).toBe(false);
  });

  it("draws the birth shapes as the two triangles of the six neighbours", () => {
    expect(birthShapeForm("cross", "hex").offsets).toHaveLength(3);
    expect(birthShapeForm("diagonal", "hex").offsets).toHaveLength(3);
    expect(birthShapeForm("ring", "hex").offsets).toHaveLength(6);
  });

  it("plays a one-cell card on both grids, and a larger one only where it is drawn", () => {
    const cell = CARD_DEFINITIONS.find(({ id }) => id === "mushroom:cell")!;
    for (const gridKind of GRID_KINDS) {
      expect(cardPatternOf(cell, gridKind)?.cells).toHaveLength(1);
    }
    // Une carte de deux cellules, dessinée pour une seule grille.
    const drawnOn = (gridKind: GridKind): CardDefinition => ({
      id: `test:two-on-${gridKind}`,
      familyId: cell.familyId,
      label: "Two",
      patterns: { [gridKind]: cardPattern("x=2;y=1;cells=11") },
    });
    for (const gridKind of GRID_KINDS) {
      for (const other of GRID_KINDS) {
        expect(isCardPlayableOn(drawnOn(gridKind), other)).toBe(
          other === gridKind,
        );
      }
    }
  });

  it("makes a drawn card for the grid it was drawn on, and only that one", () => {
    // Deux cellules de la famille la moins chère : le barème décide laquelle.
    const familyId = ["mushroom", "flora", "tree"].reduce((cheapest, id) =>
      cellCost(id) < cellCost(cheapest) ? id : cheapest,
    );
    const draft = {
      id: "custom:two",
      label: "Two",
      cells: [
        { x: 1, y: 1, familyId },
        { x: 2, y: 1, familyId },
      ],
    };
    expect(customCardIssues(draft)).toEqual([]);
    const other: Record<GridKind, GridKind> = { square: "hex", hex: "square" };
    for (const gridKind of GRID_KINDS) {
      const card = createCustomCard(draft, gridKind);
      expect(Object.keys(card.patterns ?? {})).toEqual([gridKind]);
      expect(cardPatternOf(card, gridKind)).toMatchObject({
        width: 2,
        height: 1,
      });

      const content = createMatchContent({}, [], gridKind);
      expect(content.cards.checkCreatedCard(card).accepted).toBe(true);
      const elsewhere = createMatchContent({}, [], other[gridKind]);
      expect(elsewhere.cards.checkCreatedCard(card)).toMatchObject({
        accepted: false,
        issue: "invalid",
      });
    }
  });

  it("gives the cells of a drawn card the power as it aims on that grid", () => {
    // Un pouvoir qu'une cellule seule peut porter sans dépasser le budget.
    const drafts = cardPowersOf("square").flatMap((power) =>
      power.familyIds.map((familyId) => ({
        power,
        draft: {
          id: "custom:power",
          label: "Power",
          cells: [{ x: 2, y: 2, familyId, powerIds: [power.id] }],
        },
      })),
    );
    const affordable = drafts.find(
      ({ draft }) => customCardIssues(draft).length === 0,
    );
    expect(affordable).toBeDefined();
    const { power, draft } = affordable!;
    for (const gridKind of GRID_KINDS) {
      const pattern = cardPatternOf(
        createCustomCard(draft, gridKind),
        gridKind,
      )!;
      expect(pattern.annotations).toEqual([
        { x: 0, y: 0, label: power.glyph, powerIds: [power.id] },
      ]);
      expect(pattern.cells[0]!.behaviors).toEqual([
        getCardPower(power.id, gridKind)!.behavior,
      ]);
    }
  });
});
