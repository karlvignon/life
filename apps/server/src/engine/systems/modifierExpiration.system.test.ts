import { describe, expect, it } from "vitest";
import type { LifecycleEffectsDefinition } from "@/shared/content/behaviors";
import { modifiersAt } from "../attributes/modifiers";
import { indexOf } from "../board/board";
import type { GameEngine } from "../engine";
import {
  createTestEngineWith,
  lifeAt,
  spawnCells,
  stepOnce,
} from "../Testing/fixtures";
import type { StepResult } from "../types";

/** Vie des cellules que pose `spawnCells`. */
const FULL_LIFE = 100;

type ModifierAdd = Extract<
  NonNullable<LifecycleEffectsDefinition["onBirth"]>[number],
  { type: "modifier:add" }
>;

/**
 * Fait mourir la cellule de cette case au cycle suivant, par la règle de
 * mort : elle est condamnée, comme le font l'évolution et la météo.
 */
function killAt(engine: GameEngine, x: number, y: number): StepResult {
  const { board, plants } = engine.state;
  plants.condemned.add(indexOf(board, x, y));
  return stepOnce(engine);
}

/** Cases que ce pas signale comme changées, `"x,y"`, triées. */
function touched(engine: GameEngine, result: StepResult): string[] {
  const { width } = engine.state.board;
  return [...result.touchedCells]
    .map((index) => `${index % width},${Math.floor(index / width)}`)
    .sort();
}

describe("modifierExpirationSystem", () => {
  it("ends each modifier with its own lifetime: cycles, source or never", () => {
    const duration = 2;
    const mark = (
      x: number,
      key: string,
      lifetime: ModifierAdd["lifetime"],
    ): ModifierAdd => ({
      type: "modifier:add",
      target: { x, y: 0 },
      key,
      attribute: "degrees",
      operation: "add",
      value: 1,
      lifetime,
    });
    const engine = createTestEngineWith([
      {
        id: "test-marks",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onBirth: [
          mark(1, "timed", { type: "cycles", duration }),
          mark(2, "bound", { type: "while-source-alive" }),
          mark(3, "forever", { type: "permanent" }),
        ],
      },
    ]);
    const keys = () =>
      [2, 3, 4].flatMap((x) =>
        modifiersAt(engine.state.attributes, x, 3).map(({ key }) => key),
      );
    spawnCells(engine, [
      {
        x: 1,
        y: 3,
        behaviors: [{ behaviorId: "test-marks", inheritanceRemaining: 0 }],
      },
    ]);

    stepOnce(engine);
    const bornAt = engine.state.clock.cycle;
    expect(keys()).toEqual(["timed", "bound", "forever"]);

    // Le modificateur à durée vit jusqu'à son dernier cycle inclus.
    while (engine.state.clock.cycle < bornAt + duration) stepOnce(engine);
    expect(keys()).toEqual(["timed", "bound", "forever"]);
    stepOnce(engine);
    expect(engine.state.clock.cycle).toBe(bornAt + duration + 1);
    expect(keys()).toEqual(["bound", "forever"]);

    killAt(engine, 1, 3);
    expect(keys()).toEqual(["forever"]);
  });

  it("shields a neighbouring cell with a modifier, for as long as it lasts", () => {
    const strike = 10;
    const duration = 2;
    const shieldOn = (
      target: { x: number; y: number },
      key: string,
      lifetime: ModifierAdd["lifetime"],
    ): ModifierAdd => ({
      type: "modifier:add",
      target,
      key,
      attribute: "damageResistance",
      operation: "add",
      value: 1,
      lifetime,
    });
    const engine = createTestEngineWith([
      {
        id: "test-warden",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onBirth: [
          shieldOn({ x: 1, y: 0 }, "timed", { type: "cycles", duration }),
          shieldOn({ x: 0, y: 1 }, "forever", { type: "permanent" }),
          // Case vide : un attribut de cellule n'a rien où se poser.
          shieldOn({ x: -1, y: 0 }, "nowhere", { type: "permanent" }),
        ],
        onCycle: {
          every: 1,
          effects: [
            { type: "damage", target: { x: 1, y: 0 }, amount: strike },
            { type: "damage", target: { x: 0, y: 1 }, amount: strike },
            { type: "damage", target: { x: 1, y: 1 }, amount: strike },
          ],
        },
      },
    ]);
    const { attributes } = engine.state;
    spawnCells(engine, [
      {
        x: 2,
        y: 2,
        behaviors: [{ behaviorId: "test-warden", inheritanceRemaining: 0 }],
      },
      { x: 3, y: 2 },
      { x: 2, y: 3 },
      { x: 3, y: 3 },
    ]);
    const lives = () => [
      lifeAt(engine, 3, 2),
      lifeAt(engine, 2, 3),
      lifeAt(engine, 3, 3),
    ];

    // Cycle de naissance : le coup part avant que les boucliers soient posés.
    stepOnce(engine);
    const bornAt = engine.state.clock.cycle;
    expect(lives()).toEqual([
      FULL_LIFE - strike,
      FULL_LIFE - strike,
      FULL_LIFE - strike,
    ]);
    expect(attributes.modifiers.size).toBe(2);
    expect(modifiersAt(attributes, 1, 2)).toEqual([]);

    // Tant que les boucliers tiennent, seule la cellule sans bouclier encaisse.
    while (engine.state.clock.cycle < bornAt + duration) stepOnce(engine);
    expect(lives()).toEqual([
      FULL_LIFE - strike,
      FULL_LIFE - strike,
      FULL_LIFE - strike * (1 + duration),
    ]);

    // Le bouclier à durée tombe ; le permanent reste.
    stepOnce(engine);
    expect(lives()).toEqual([
      FULL_LIFE - strike * 2,
      FULL_LIFE - strike,
      FULL_LIFE - strike * (2 + duration),
    ]);
    expect(attributes.modifiers.size).toBe(1);
  });

  it("notes a change on a cell whenever one of its modifiers comes or goes", () => {
    const duration = 2;
    const vigour = (
      target: { x: number; y: number },
      key: string,
      lifetime: ModifierAdd["lifetime"],
    ): ModifierAdd => ({
      type: "modifier:add",
      target,
      key,
      attribute: "maximumLife",
      operation: "add",
      value: 50,
      lifetime,
    });
    const engine = createTestEngineWith([
      {
        id: "test-vigour",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onBirth: [
          vigour({ x: 1, y: 0 }, "timed", { type: "cycles", duration }),
          vigour({ x: 0, y: 1 }, "bound", { type: "while-source-alive" }),
        ],
      },
    ]);
    spawnCells(engine, [
      {
        x: 2,
        y: 2,
        behaviors: [{ behaviorId: "test-vigour", inheritanceRemaining: 0 }],
      },
      { x: 3, y: 2 },
      { x: 2, y: 3 },
    ]);
    // Ce que la projection observe : les cases que chaque pas signale. Les
    // poses directes du test n'en font pas partie.
    engine.state.board.touched.clear();

    // Pose : les deux cellules qui reçoivent un modificateur.
    expect(touched(engine, stepOnce(engine))).toEqual(["2,3", "3,2"]);
    const bornAt = engine.state.clock.cycle;

    // Rien ne bouge tant que rien n'expire.
    while (engine.state.clock.cycle < bornAt + duration) {
      expect(touched(engine, stepOnce(engine))).toEqual([]);
    }

    // Échéance : seule la cellule dont le modificateur tombe.
    expect(touched(engine, stepOnce(engine))).toEqual(["3,2"]);

    // Mort de la source : la cellule qu'elle soutenait, et sa propre case,
    // désormais vide.
    expect(touched(engine, killAt(engine, 2, 2))).toEqual(["2,2", "2,3"]);
  });
});
