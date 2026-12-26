import { describe, expect, it } from "vitest";
import { ATTRIBUTES } from "../../content/attributes";
import {
  innateModifiers,
  type CellModifiersBehaviorDefinition,
} from "../../content/behaviors";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "../../content/catalogs/builtinBehaviors";
import { BUILTIN_ESSENCE_DEFINITIONS } from "../../content/catalogs/builtinEssences";
import { resolveDamage } from "../../content/effects";
import { aggregateAttribute } from "../../content/modifiers";
import { indexOf, type CellSeed, type CellState } from "../board/board";
import type { GameEngine } from "../engine";
import { createTestEngineWith, spawnCells } from "../Testing/fixtures";
import { addCellModifier } from "./modifiers";
import { addToBase, applyDamage, applyHeal, settleCell } from "./writes";

const WIDTH = 5;
const LIFE = 60;
const MAXIMUM_LIFE = 100;
const REPRODUCTION_POINTS = 10;

const HALF_ARMOUR: CellModifiersBehaviorDefinition = {
  id: "half-armour",
  kind: "cell.modifiers",
  inheritableScore: 0,
  modifiers: [{ attribute: "damageResistance", operation: "add", value: 0.5 }],
};
const VIGOUR: CellModifiersBehaviorDefinition = {
  id: "vigour",
  kind: "cell.modifiers",
  inheritableScore: 0,
  modifiers: [{ attribute: "maximumLife", operation: "add", value: 20 }],
};

/** Résistance que l'essence `fixture` donne à ses cellules, lue du contenu. */
const FIXTURE_RESISTANCE = aggregateAttribute(
  "damageResistance",
  0,
  innateModifiers(
    BUILTIN_BEHAVIOR_DEFINITIONS.filter(({ id }) =>
      BUILTIN_ESSENCE_DEFINITIONS.find(
        (essence) => essence.id === "fixture",
      )!.modifierBehaviorIds.includes(id),
    ),
  ),
);

const createEngine = (): GameEngine =>
  createTestEngineWith([HALF_ARMOUR, VIGOUR], { size: WIDTH });

function spawn(
  engine: GameEngine,
  cell: Partial<CellSeed> = {},
  ...carried: CellModifiersBehaviorDefinition[]
): CellState {
  const [created] = spawnCells(engine, [
    {
      x: 1,
      y: 1,
      life: LIFE,
      maximumLife: MAXIMUM_LIFE,
      reproductionPoints: REPRODUCTION_POINTS,
      behaviors: carried.map(({ id }) => ({
        behaviorId: id,
        inheritanceRemaining: 0,
      })),
      ...cell,
    },
  ]);
  return created!;
}

describe("attribute writes", () => {
  it("removes the full hit from an unprotected cell", () => {
    const engine = createEngine();
    const { state } = engine;
    const cell = spawn(engine);

    expect(applyDamage(state, cell, 15)).toBe(15);
    expect(cell.life).toBe(45);
    // La vie ne descend pas sous zéro : la mort est décidée par l'appelant.
    expect(applyDamage(state, cell, 100)).toBe(100);
    expect(cell.life).toBe(ATTRIBUTES.life.minimum);
  });

  it("passes a hit through the damage reductions of the cell", () => {
    const engine = createEngine();
    const { state } = engine;
    const armoured = spawn(engine, {}, HALF_ARMOUR);
    const immune = spawn(engine, { x: 3, y: 3, essenceId: "fixture" });
    const absorbed = resolveDamage(20, FIXTURE_RESISTANCE);

    expect(applyDamage(state, armoured, 20)).toBe(10);
    expect(armoured.life).toBe(50);
    expect(applyDamage(state, immune, 20)).toBe(absorbed);
    expect(immune.life).toBe(LIFE - absorbed);
  });

  it("never turns a negative hit into a heal", () => {
    const engine = createEngine();
    const cell = spawn(engine);

    expect(applyDamage(engine.state, cell, -30)).toBe(0);
    expect(cell.life).toBe(60);
  });

  it("heals up to the maximum life, modifiers included", () => {
    const engine = createEngine();
    const { state } = engine;
    const plain = spawn(engine);
    const vigorous = spawn(engine, { x: 3, y: 3 }, VIGOUR);

    expect(applyHeal(state, plain, 25)).toBe(25);
    expect(applyHeal(state, plain, 25)).toBe(15);
    expect(plain.life).toBe(100);
    expect(applyHeal(state, plain, 25)).toBe(0);

    expect(applyHeal(state, vigorous, 500)).toBe(60);
    expect(vigorous.life).toBe(120);
  });

  it("never lets life exceed the maximum life, whatever adds to it", () => {
    const engine = createEngine();
    const { state } = engine;
    const cell = spawn(engine);

    // 60 + 70 dépasserait 100 : seuls 40 sont ajoutés.
    expect(addToBase(state, cell, "life", 70)).toBe(40);
    expect(cell.life).toBe(100);
    expect(applyHeal(state, cell, 5)).toBe(0);
    expect(cell.life).toBe(100);
  });

  it("takes life back when the maximum life drops below it", () => {
    const engine = createEngine();
    const { state } = engine;
    const cell = spawn(engine, { life: 90 });

    expect(addToBase(state, cell, "maximumLife", -30)).toBe(-30);
    expect(cell).toMatchObject({ life: 70, maximumLife: 70 });
    // Remonter la vie maximale ne rend pas la vie perdue.
    addToBase(state, cell, "maximumLife", 30);
    expect(cell.life).toBe(70);
  });

  it("settles life after a modifier lowered the maximum life", () => {
    const engine = createEngine();
    const { state } = engine;
    const cell = spawn(engine, { life: 90 });
    addCellModifier(state.attributes, cell.lifeId, {
      key: "frailty",
      attribute: "maximumLife",
      operation: "percent",
      value: -0.5,
      sourceLifeId: "source",
      sourceEssenceId: "static",
      sourceX: 0,
      sourceY: 0,
    });

    expect(settleCell(state, cell)).toBe(40);
    expect(cell.life).toBe(50);
    // Déjà dans ses bornes : rien à retirer.
    expect(settleCell(state, cell)).toBe(0);
  });

  it("keeps every stored base inside the bounds of its attribute", () => {
    const engine = createEngine();
    const { state } = engine;
    const cell = spawn(engine);
    const lowestPoints = ATTRIBUTES.reproductionPoints.minimum;
    const lowestMaximumLife = ATTRIBUTES.maximumLife.minimum;

    expect(addToBase(state, cell, "reproductionPoints", -4)).toBe(-4);
    expect(addToBase(state, cell, "reproductionPoints", -40)).toBe(
      lowestPoints - (REPRODUCTION_POINTS - 4),
    );
    expect(cell.reproductionPoints).toBe(lowestPoints);

    expect(addToBase(state, cell, "maximumLife", -500)).toBe(
      lowestMaximumLife - MAXIMUM_LIFE,
    );
    // La vie suit la vie maximale jusqu'à sa borne.
    expect(cell).toMatchObject({
      life: lowestMaximumLife,
      maximumLife: lowestMaximumLife,
    });
  });

  it("notes what changed, and the cells an invariant left without life", () => {
    const engine = createEngine();
    const { state } = engine;
    const { board, attributes } = state;
    const hit = spawn(engine);
    const untouched = spawn(engine, { x: 3, y: 3, essenceId: "fixture" });
    const drained = spawn(engine, { x: 2, y: 2 });
    board.touched.clear();

    applyDamage(state, hit, 10);
    addToBase(state, hit, "reproductionPoints", 2);
    // Coup absorbé : rien n'a changé, rien n'est noté.
    applyDamage(state, untouched, 10);
    addToBase(state, drained, "maximumLife", -MAXIMUM_LIFE);

    expect(attributes.depleted).toEqual(
      new Map([[drained.lifeId, indexOf(board, drained.x, drained.y)]]),
    );
    expect(board.touched).toEqual(
      new Set([
        indexOf(board, hit.x, hit.y),
        indexOf(board, drained.x, drained.y),
      ]),
    );
    expect(board.touched.has(indexOf(board, untouched.x, untouched.y))).toBe(
      false,
    );
  });
});
