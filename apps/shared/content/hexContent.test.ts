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
import { cardPowersOf, getCardPower, HEAL_RANGE } from "./cards/CardPower";
import { cellCost } from "./cards/CardCost";
import { createCustomCard, customCardIssues } from "./cards/CustomCard";
import {
  essenceCellBehaviors,
  TURNING_MUSHROOM_SEQUENCE_TEXT,
} from "./cards/EssenceBehaviors";
import { builtinBehaviorsOf } from "./catalogs/builtinBehaviors";
import { rangeOffsets, type CellOffset, type GridKind } from "./map/grid";
import { GRID_KINDS, gridShapeOf } from "./map/mapGrid";
import { createMatchContent } from "./matchContent";
import {
  SPORE_DROP_RANGE,
  sporeDropOffsetsOf,
  sporeGerminationNeighborsOf,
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

  it("splits the ring of neighbours between the cross and the diagonal, once turned", () => {
    const of = (shapeId: "cross" | "diagonal" | "ring") =>
      keys(birthShapeForm(shapeId, gridKind).offsets);
    expect(of("ring")).toEqual(keys(shape.neighborOffsets));
    // En cases hexagonales, les deux sont le même triangle : c'est tourné
    // d'un cran qu'il prend les voisines qui restent.
    const diagonal =
      gridKind === "hex"
        ? keys(
            birthShapeForm("diagonal", gridKind).offsets.map((offset) =>
              shape.rotateOffset(offset, shape.rotations[1]!),
            ),
          )
        : of("diagonal");
    expect([...of("cross"), ...diagonal].sort()).toEqual(of("ring"));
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
      "thornburst",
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

  it("drops spores along an arm per adjacent cell", () => {
    const drop = sporeDropOffsetsOf(gridKind);
    expect(drop).toHaveLength(shape.adjacentOffsets.length * SPORE_DROP_RANGE);
    expect(new Set(keys(drop)).size).toBe(drop.length);
    expect(Math.max(...drop.map((offset) => shape.offsetLength(offset)))).toBe(
      SPORE_DROP_RANGE,
    );
    expect(
      keys(drop.filter((offset) => shape.offsetLength(offset) === 1)),
    ).toEqual(keys(shape.adjacentOffsets));

    expect(sporeGerminationNeighborsOf(gridKind)).toBe(shape.adjacentOffsets);
  });

  it("heals every cell within the range it states, but its carrier", () => {
    const { behavior, rulesText } = getCardPower("heal", gridKind)!;
    const targets = offsetsIn(behavior);
    const lengths = targets.map((offset) => shape.offsetLength(offset));
    expect(keys(targets)).toEqual(keys(rangeOffsets(shape, HEAL_RANGE)));
    expect(Math.min(...lengths)).toBe(1);
    expect(Math.max(...lengths)).toBe(HEAL_RANGE);
    expect(rulesText).toContain(`à ${HEAL_RANGE} cases ou moins`);
  });

  it("turns a mushroom in the directions its rules text draws", () => {
    const [sequence] = essenceCellBehaviors("turning-mushroom", gridKind);
    if (sequence?.kind !== "cell.relative-sequence") throw new Error("kind");
    const drawn: Record<string, string> = {
      "0,1": "↓",
      "1,0": "→",
      "-1,1": "↙",
    };
    const arrows = sequence.offsets.map(({ x, y }) => {
      // Sur une grille hexagonale, une rangée décale d'une demi-case.
      const across = Math.sign(gridKind === "hex" ? x + y / 2 : x);
      return drawn[`${across},${y}`];
    });
    expect(arrows.join(", ")).toBe(TURNING_MUSHROOM_SEQUENCE_TEXT[gridKind]);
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

  it("draws the cross and the diagonal as one triangle of the six neighbours", () => {
    expect(birthShapeForm("cross", "hex").offsets).toHaveLength(3);
    expect(birthShapeForm("diagonal", "hex")).toEqual(
      birthShapeForm("cross", "hex"),
    );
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
