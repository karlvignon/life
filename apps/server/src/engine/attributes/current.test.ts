import { describe, expect, it } from "vitest";
import type { ActiveModifierRecord } from "@/shared/content/activeModifiers";
import { ATTRIBUTES } from "@/shared/content/attributes";
import {
  innateModifiers,
  type BehaviorDefinition,
  type CellModifiersBehaviorDefinition,
} from "@/shared/content/behaviors";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "@/shared/content/catalogs/builtinBehaviors";
import { BUILTIN_ESSENCE_DEFINITIONS } from "@/shared/content/catalogs/builtinEssences";
import { resolveDamage } from "@/shared/content/effects";
import { aggregateAttribute } from "@/shared/content/modifiers";
import type { WeatherValues } from "@/shared/content/weather";
import type { CellSeed, CellState } from "../board/board";
import type { GameEngine } from "../engine";
import { createTestEngineWith, spawnCells } from "../Testing/fixtures";
import type { MatchState } from "../types";
import {
  currentAttribute,
  currentTileAttribute,
  innateModifiersOf,
} from "./current";
import { addTileModifier, modifiersAt, modifiersOfCell } from "./modifiers";

// La lecture est vérifiée avec la source réelle de modificateurs innés : les
// comportements `cell.modifiers` de l'essence et de la cellule.
const WIDTH = 5;
const HIT = 10;

const reduction = (ratio: number): CellModifiersBehaviorDefinition => ({
  id: `reduction-${ratio}`,
  kind: "cell.modifiers",
  inheritableScore: 0,
  modifiers: [
    { attribute: "damageResistance", operation: "add", value: ratio },
  ],
});

const HALF = reduction(0.5);
const QUARTER = reduction(0.25);
const TOUGH: CellModifiersBehaviorDefinition = {
  id: "tough",
  kind: "cell.modifiers",
  inheritableScore: 0,
  modifiers: [
    { attribute: "maximumLife", operation: "add", value: 20 },
    { attribute: "maximumLife", operation: "percent", value: 0.5 },
  ],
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

// Adulte à la naissance, sauf pour le test qui fixe une durée de pousse.
const createEngine = (
  options: { growthCycles?: Record<string, number> } = {},
): GameEngine =>
  createTestEngineWith([HALF, QUARTER, TOUGH], {
    size: WIDTH,
    gameData: options.growthCycles
      ? { growthCycles: options.growthCycles }
      : undefined,
  });

function spawn(
  engine: GameEngine,
  cell: Partial<CellSeed> & { x: number; y: number },
): CellState {
  const [created] = spawnCells(engine, [
    { life: 100, maximumLife: 100, reproductionPoints: 10, ...cell },
  ]);
  return created!;
}

const carrying = (...definitions: BehaviorDefinition[]) =>
  definitions.map(({ id }) => ({ behaviorId: id, inheritanceRemaining: 0 }));

// Un nom par modificateur : reposé sous le même nom, il se remplacerait.
const tileModifier = (
  modifier: Pick<ActiveModifierRecord, "attribute" | "operation" | "value">,
): ActiveModifierRecord => ({
  key: `${modifier.attribute}:${modifier.operation}:${modifier.value}`,
  sourceLifeId: "source",
  sourceEssenceId: "static",
  sourceX: 0,
  sourceY: 0,
  ...modifier,
});

/** Météo en vigueur : la base des attributs de case. */
const setWeather = (engine: GameEngine, values: WeatherValues): void => {
  engine.state.weather.snapshot = {
    ...engine.state.weather.snapshot,
    ...values,
  };
};

/** Ce qu'un coup de HIT retire à la cellule, vu sa résistance courante. */
const hitOn = (state: MatchState, cell: CellState): number =>
  resolveDamage(HIT, currentAttribute(state, cell, "damageResistance"));

describe("attribute reads", () => {
  it("reads a base as it is stored when nothing modifies it", () => {
    const engine = createEngine();
    const { state } = engine;
    const cell = spawn(engine, {
      x: 1,
      y: 1,
      life: 40,
      maximumLife: 80,
      reproductionPoints: 7,
    });

    expect(currentAttribute(state, cell, "life")).toBe(40);
    expect(currentAttribute(state, cell, "maximumLife")).toBe(80);
    expect(currentAttribute(state, cell, "reproductionPoints")).toBe(7);
    expect(currentAttribute(state, cell, "seedRange")).toBe(0);
    expect(currentAttribute(state, cell, "damageResistance")).toBe(0);
    expect(hitOn(state, cell)).toBe(HIT);
    expect(innateModifiersOf(state, cell)).toEqual([]);
    expect(modifiersOfCell(state.attributes, cell.lifeId)).toEqual([]);
  });

  it("applies the innate modifiers of the cell and of its essence", () => {
    const engine = createEngine();
    const { state } = engine;
    const armoured = spawn(engine, {
      x: 1,
      y: 1,
      behaviors: carrying(HALF, QUARTER, TOUGH),
    });
    const fixture = spawn(engine, { x: 2, y: 1, essenceId: "fixture" });

    expect(currentAttribute(state, armoured, "damageResistance")).toBe(
      aggregateAttribute("damageResistance", 0, [
        ...innateModifiers([HALF, QUARTER]),
      ]),
    );
    expect(hitOn(state, armoured)).toBe(2.5);
    expect(currentAttribute(state, armoured, "maximumLife")).toBe(
      (100 + 20) * 1.5,
    );
    expect(hitOn(state, fixture)).toBe(resolveDamage(HIT, FIXTURE_RESISTANCE));
    expect(
      innateModifiersOf(state, armoured).filter(
        ({ attribute }) => attribute === "damageResistance",
      ),
    ).toHaveLength(2);
  });

  it("keeps innate modifiers silent while the cell is growing", () => {
    const engine = createEngine({ growthCycles: { static: 2 } });
    const { state } = engine;
    state.clock.cycle = 1;
    const cell = spawn(engine, { x: 1, y: 1, behaviors: carrying(HALF) });

    expect(hitOn(state, cell)).toBe(HIT);

    // La cellule est adulte deux cycles après sa naissance.
    state.clock.cycle = 3;
    expect(hitOn(state, cell)).toBe(HIT / 2);
  });

  it("reads tile attributes from the weather and the modifiers of the tile", () => {
    const engine = createEngine();
    const { state } = engine;
    setWeather(engine, { degrees: 20, windStrength: 8 });
    addTileModifier(
      state.attributes,
      1,
      1,
      tileModifier({ attribute: "degrees", operation: "add", value: -2 }),
    );
    addTileModifier(
      state.attributes,
      1,
      1,
      tileModifier({
        attribute: "windStrength",
        operation: "percent",
        value: 0.5,
      }),
    );
    const here = spawn(engine, { x: 1, y: 1 });
    const elsewhere = spawn(engine, { x: 3, y: 3 });

    expect(currentAttribute(state, here, "degrees")).toBe(18);
    expect(currentAttribute(state, here, "windStrength")).toBe(12);
    expect(currentAttribute(state, elsewhere, "degrees")).toBe(20);
    expect(currentTileAttribute(state, 1, 1, "degrees")).toBe(18);
    expect(currentTileAttribute(state, 0, 0, "windStrength")).toBe(8);
    expect(
      modifiersAt(state.attributes, here.x, here.y).filter(
        ({ attribute }) => attribute === "degrees",
      ),
    ).toHaveLength(1);
  });

  it("reads the guard of a tile from its modifiers alone, capped by the attribute", () => {
    const engine = createEngine();
    const { state } = engine;
    const cap = ATTRIBUTES.guard.maximum;
    setWeather(engine, { degrees: 20, windStrength: 8 });
    const here = spawn(engine, { x: 1, y: 1 });

    // La météo ne garde personne.
    expect(currentTileAttribute(state, 1, 1, "guard")).toBe(0);
    expect(currentAttribute(state, here, "guard")).toBe(0);

    addTileModifier(
      state.attributes,
      1,
      1,
      tileModifier({ attribute: "guard", operation: "add", value: cap / 2 }),
    );
    expect(currentAttribute(state, here, "guard")).toBe(cap / 2);

    addTileModifier(
      state.attributes,
      1,
      1,
      tileModifier({ attribute: "guard", operation: "add", value: cap }),
    );
    expect(currentTileAttribute(state, 1, 1, "guard")).toBe(cap);
    expect(currentTileAttribute(state, 2, 2, "guard")).toBe(0);
  });

  it("reads the silence of a tile from its modifiers alone, one share on top of the other", () => {
    const engine = createEngine();
    const { state } = engine;
    setWeather(engine, { degrees: 20, windStrength: 8 });
    const here = spawn(engine, { x: 1, y: 1 });

    // La météo ne fait taire personne.
    expect(currentTileAttribute(state, 1, 1, "silence")).toBe(0);
    expect(currentAttribute(state, here, "silence")).toBe(0);

    addTileModifier(
      state.attributes,
      1,
      1,
      tileModifier({ attribute: "silence", operation: "add", value: 1 }),
    );
    expect(currentAttribute(state, here, "silence")).toBe(1);

    // Sans plafond : deux sources se comptent toutes les deux.
    addTileModifier(
      state.attributes,
      1,
      1,
      tileModifier({ attribute: "silence", operation: "add", value: 2 }),
    );
    expect(currentTileAttribute(state, 1, 1, "silence")).toBe(3);
    expect(currentTileAttribute(state, 2, 2, "silence")).toBe(0);
    // Les autres attributs de la case n'en savent rien.
    expect(currentTileAttribute(state, 1, 1, "guard")).toBe(0);
    expect(currentTileAttribute(state, 1, 1, "degrees")).toBe(20);
  });

  it("gives the same tile value whatever the order the modifiers were added in", () => {
    const modifiers = [
      tileModifier({ attribute: "degrees", operation: "add", value: 4 }),
      tileModifier({ attribute: "degrees", operation: "percent", value: 0.5 }),
      tileModifier({ attribute: "degrees", operation: "add", value: -1 }),
    ];
    const read = (ordered: ActiveModifierRecord[]): number => {
      const engine = createEngine();
      setWeather(engine, { degrees: 10, windStrength: 0 });
      for (const modifier of ordered) {
        addTileModifier(engine.state.attributes, 2, 2, modifier);
      }
      return currentTileAttribute(engine.state, 2, 2, "degrees");
    };

    expect(read(modifiers)).toBe((10 + 4 - 1) * 1.5);
    expect(read([...modifiers].reverse())).toBe(read(modifiers));
  });
});
