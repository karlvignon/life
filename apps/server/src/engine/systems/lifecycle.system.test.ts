import { describe, expect, it } from "vitest";
import type {
  CellBehaviorDefinition,
  LifecycleEffectsDefinition,
} from "../../content/behaviors";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "../../content/catalogs/builtinBehaviors";
import { createInitialCellState } from "../../content/essenceDefinitions";
import { modifiersAt } from "../attributes/modifiers";
import { indexOf } from "../board/board";
import { matchContent } from "../content";
import type { GameEngine } from "../engine";
import {
  createTestEngine,
  createTestEngineWith,
  lifeAt,
  livingPositions,
  spawnCells,
  stepOnce,
  stepWithoutCycle,
} from "../Testing/fixtures";
import type { StepResult } from "../types";

/** Règle intégrée dont les tests dérivent leurs valeurs attendues. */
const TREE_AURA = (
  BUILTIN_BEHAVIOR_DEFINITIONS.find(
    ({ id }) => id === "tree-temperature-aura",
  ) as LifecycleEffectsDefinition
).onBirth!.find((effect) => effect.type === "modifier:add")!;

/** Vie des cellules que pose `spawnCells`. */
const FULL_LIFE = 100;

/** Vie d'une cellule de cette essence à sa naissance. */
function birthLife(engine: GameEngine, essenceId: string): number {
  const { essences } = matchContent(engine.state);
  return createInitialCellState(essences.get(essenceId)).life;
}

/**
 * Fait mourir la cellule de cette case au cycle suivant, par la règle de
 * mort : elle est condamnée, comme le font l'évolution et la météo.
 */
function killAt(engine: GameEngine, x: number, y: number): StepResult {
  const { board, plants } = engine.state;
  plants.condemned.add(indexOf(board, x, y));
  return stepOnce(engine);
}

/** Noms des modificateurs actifs, dans l'ordre de pose. */
function modifierKeys(engine: GameEngine): string[] {
  return [...engine.state.attributes.modifiers.values()].map(
    ({ modifier }) => modifier.key,
  );
}

describe("lifecycleSystem", () => {
  it("turns lifecycle hooks into modifiers that may target empty cells", () => {
    if (TREE_AURA.type !== "modifier:add") throw new Error("unexpected aura");
    const engine = createTestEngine({ size: 5 });
    spawnCells(engine, [{ x: 2, y: 2, essenceId: "tree" }]);

    stepOnce(engine);

    expect(modifiersAt(engine.state.attributes, 2, 1)).toEqual([
      expect.objectContaining({
        key: TREE_AURA.key,
        attribute: TREE_AURA.attribute,
        value: TREE_AURA.value,
      }),
    ]);
  });

  it("takes a cell's modifiers away with it, whoever placed them", () => {
    const engine = createTestEngineWith([
      {
        id: "test-blessing",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onBirth: [
          {
            type: "modifier:add",
            target: { x: 1, y: 0 },
            key: "vigour",
            attribute: "maximumLife",
            operation: "add",
            value: 50,
            lifetime: { type: "permanent" },
          },
          {
            type: "modifier:add",
            target: { x: 0, y: 1 },
            key: "bound-vigour",
            attribute: "maximumLife",
            operation: "add",
            value: 50,
          },
        ],
      },
    ]);
    spawnCells(engine, [
      {
        x: 2,
        y: 2,
        behaviors: [{ behaviorId: "test-blessing", inheritanceRemaining: 0 }],
      },
      { x: 3, y: 2 },
      { x: 2, y: 3 },
    ]);
    stepOnce(engine);
    expect(modifierKeys(engine)).toEqual(["vigour", "bound-vigour"]);

    // La cellule bénie meurt : son modificateur permanent part avec elle.
    killAt(engine, 3, 2);
    expect(modifierKeys(engine)).toEqual(["bound-vigour"]);

    // La source meurt : celui qui dépendait de sa vie tombe aussi.
    killAt(engine, 2, 2);
    expect(engine.state.attributes.modifiers.size).toBe(0);
  });

  it("does not stack a modifier a cell places again at every cycle", () => {
    const engine = createTestEngineWith([
      {
        id: "test-chill",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onCycle: {
          every: 1,
          effects: [
            {
              type: "modifier:add",
              target: { x: 1, y: 0 },
              key: "chill",
              attribute: "degrees",
              operation: "add",
              value: -1,
              lifetime: { type: "permanent" },
            },
          ],
        },
      },
    ]);
    spawnCells(engine, [
      {
        x: 2,
        y: 2,
        behaviors: [{ behaviorId: "test-chill", inheritanceRemaining: 0 }],
      },
    ]);

    for (let cycle = 1; cycle <= 4; cycle++) stepOnce(engine);

    // Reposé à chaque cycle par la même cellule : toujours un seul.
    expect(modifiersAt(engine.state.attributes, 3, 2)).toHaveLength(1);
  });

  it("kills, with its death hooks, a cell whose maximum life falls to zero", () => {
    const lastBreath = 30;
    const engine = createTestEngineWith([
      {
        id: "test-wither",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onBirth: [
          {
            type: "modifier:add",
            target: { x: 1, y: 0 },
            key: "wither",
            attribute: "maximumLife",
            operation: "percent",
            value: -1,
            lifetime: { type: "permanent" },
          },
        ],
      },
      {
        id: "test-last-breath",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onDeath: [
          { type: "damage", target: { x: 0, y: 1 }, amount: lastBreath },
        ],
      },
    ]);
    spawnCells(engine, [
      {
        x: 2,
        y: 2,
        behaviors: [{ behaviorId: "test-wither", inheritanceRemaining: 0 }],
      },
      {
        x: 3,
        y: 2,
        behaviors: [
          { behaviorId: "test-last-breath", inheritanceRemaining: 0 },
        ],
      },
      { x: 3, y: 3 },
    ]);

    // Le modificateur se pose en fin de résolution : la vie tombe à zéro
    // sans qu'aucun coup ait été porté.
    stepWithoutCycle(engine);
    expect(lifeAt(engine, 3, 2)).toBe(0);
    // La règle de mort la reprend, effets de mort compris.
    stepWithoutCycle(engine);
    expect(lifeAt(engine, 3, 2)).toBeNull();
    expect(lifeAt(engine, 3, 3)).toBe(FULL_LIFE - lastBreath);
    expect(lifeAt(engine, 2, 2)).toBe(FULL_LIFE);
  });

  it("applies cycle hooks once per cycle and to cells born earlier only", () => {
    const sting = 1;
    const engine = createTestEngineWith([
      {
        id: "test-damage-north",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onCycle: {
          every: 1,
          effects: [{ type: "damage", target: { x: 0, y: -1 }, amount: sting }],
        },
      },
    ]);
    // Le blinker fait naître (2,1), cible de l'effet de la cellule centrale.
    spawnCells(
      engine,
      [1, 2, 3].map((x) => ({
        x,
        y: 2,
        essenceId: "game-of-life",
        behaviors:
          x === 2
            ? [{ behaviorId: "test-damage-north", inheritanceRemaining: 0 }]
            : [],
      })),
    );
    stepOnce(engine);
    for (let i = 0; i < 2; i++) stepWithoutCycle(engine);

    expect(livingPositions(engine)).toEqual(["2,1", "2,2", "2,3"]);
    expect(lifeAt(engine, 2, 1)).toBe(
      birthLife(engine, "game-of-life") - sting,
    );
  });

  it("kills cells whose life is depleted by hook damage, in cascade", () => {
    const explosive: CellBehaviorDefinition = {
      id: "test-explosive",
      kind: "lifecycle.effects",
      inheritableScore: 0,
      onDeath: [
        { type: "damage", target: { x: 1, y: 0 }, amount: FULL_LIFE },
        { type: "damage", target: { x: -1, y: 0 }, amount: FULL_LIFE },
      ],
    };
    const engine = createTestEngineWith([
      explosive,
      {
        id: "test-detonator",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onCycle: {
          every: 1,
          effects: [
            { type: "damage", target: { x: 1, y: 0 }, amount: FULL_LIFE },
          ],
        },
      },
    ]);
    const explosiveBehavior = [
      { behaviorId: "test-explosive", inheritanceRemaining: 0 },
    ];
    spawnCells(engine, [
      {
        x: 0,
        y: 3,
        behaviors: [{ behaviorId: "test-detonator", inheritanceRemaining: 0 }],
      },
      { x: 1, y: 3, behaviors: explosiveBehavior },
      { x: 2, y: 3, behaviors: explosiveBehavior },
      { x: 3, y: 3, behaviors: explosiveBehavior },
      { x: 4, y: 3 },
      { x: 5, y: 3 },
    ]);
    stepOnce(engine);

    // (0,3) est tué par le retour de flamme de (1,3) ; (5,3) est hors portée.
    expect(livingPositions(engine)).toEqual(["5,3"]);
  });

  it("lets a hook replace a living cell and limits inherited behaviors", () => {
    const engine = createTestEngineWith([
      {
        id: "test-duplicate",
        kind: "lifecycle.effects",
        inheritableScore: 1,
        onDeath: [
          {
            type: "spawn-essence",
            target: { x: 1, y: 0 },
            essenceId: "static",
            collision: "replace",
            inheritSourceBehaviors: true,
          },
        ],
      },
      {
        id: "test-self-destruct",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onCycle: {
          every: 1,
          effects: [{ type: "damage", target: { x: 0, y: 0 }, amount: 1_000 }],
        },
      },
    ]);
    spawnCells(engine, [
      {
        x: 1,
        y: 1,
        behaviors: [
          { behaviorId: "test-duplicate", inheritanceRemaining: 1 },
          { behaviorId: "test-self-destruct", inheritanceRemaining: -1 },
        ],
      },
      { x: 2, y: 1, life: 42 },
    ]);

    stepOnce(engine);
    // (1,1) meurt et remplace (2,1) par un descendant.
    expect(livingPositions(engine)).toEqual(["2,1"]);
    expect(lifeAt(engine, 2, 1)).toBe(birthLife(engine, "static"));

    stepOnce(engine);
    // Le descendant porte encore le comportement (budget épuisé) : il
    // engendre un dernier descendant qui, lui, n'en hérite plus.
    expect(livingPositions(engine)).toEqual(["3,1"]);

    stepOnce(engine);
    expect(livingPositions(engine)).toEqual([]);
  });
});
