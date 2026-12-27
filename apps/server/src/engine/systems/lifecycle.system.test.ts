import { describe, expect, it } from "vitest";
import type {
  CellBehaviorDefinition,
  LifecycleEffectsDefinition,
} from "@/shared/content/behaviors";
import { ATTRIBUTES } from "@/shared/content/attributes";
import {
  DUPLICATION_POWER,
  EXPLOSIVE_DAMAGE,
  EXPLOSIVE_POWER,
  GUARDIAN_POWER,
  HEAL_POWER,
  POISON_DAMAGE,
  POISON_POWER,
  SILENCER_POWER,
  SPORE_POWER,
  THORNBURST_DAMAGE,
  THORNBURST_POWER,
  VITALITY_POWER,
} from "@/shared/content/cards/CardPower";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "@/shared/content/catalogs/builtinBehaviors";
import { splitDamage } from "@/shared/content/effects";
import { createInitialCellState } from "@/shared/content/essenceDefinitions";
import { NO_GROWTH_CYCLES } from "@/shared/content/growth";
import { BLUE_TEAM_ID, RED_TEAM_ID } from "@/shared/content/roster";
import { sporeDropOffsetsOf, SPORE_DROP_RANGE } from "@/shared/content/spores";
import { toBehaviorInstance } from "@/shared/content/behaviorInstances";
import { addTileModifier, modifiersAt } from "../attributes/modifiers";
import { cellAt, dropSpore, gridOf, heritageOf, indexOf } from "../board/board";
import { inheritBehaviorInstances } from "../plants/evolution/inheritance";
import { matchContent } from "../content";
import type { GameEngine } from "../engine";
import {
  BLUE_PLAYER,
  createTestEngine,
  createTestEngineWith,
  lifeAt,
  livingPositions,
  RED_PLAYER,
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

/** Ce que porte une cellule gardienne, et la part qu'elle pose autour d'elle. */
const GUARDIAN = [
  { behaviorId: GUARDIAN_POWER.behavior.id, inheritanceRemaining: 0 },
];
const GUARD_SHARE = (() => {
  const [effect] = (GUARDIAN_POWER.behavior as LifecycleEffectsDefinition)
    .onBirth!;
  if (effect?.type !== "modifier:add") throw new Error("unexpected guard");
  return effect.value;
})();
/** Part d'un coup qu'il détourne à lui seul : sa garde, sous le plafond. */
const GUARDED = Math.min(GUARD_SHARE, ATTRIBUTES.guard.maximum);
/** Rythme et montant du soin, lus dans le pouvoir. */
const HEAL = (() => {
  const { onCycle } = HEAL_POWER.behavior as LifecycleEffectsDefinition;
  const [effect] = onCycle!.effects;
  if (effect?.type !== "heal") throw new Error("unexpected heal");
  return { every: onCycle!.every, amount: effect.amount };
})();
/** Coup du frappeur des tests de garde : une cellule pleine y survit deux fois. */
const STRIKE = 40;
/** Frappe à chaque cycle la case à sa droite. */
const STRIKER: CellBehaviorDefinition = {
  id: "test-striker",
  kind: "lifecycle.effects",
  inheritableScore: 0,
  onCycle: {
    every: 1,
    effects: [{ type: "damage", target: { x: 1, y: 0 }, amount: STRIKE }],
  },
};
const STRIKES = [{ behaviorId: STRIKER.id, inheritanceRemaining: 0 }];
const RED = { playerId: RED_PLAYER, teamId: RED_TEAM_ID };

/** Parts de `guard` posées sur la case. */
function guardAt(engine: GameEngine, x: number, y: number): number[] {
  return modifiersAt(engine.state.attributes, x, y)
    .filter(({ attribute }) => attribute === "guard")
    .map(({ value }) => value);
}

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

  it("makes a guardian take its share of the hits its neighbouring allies receive", () => {
    const engine = createTestEngineWith([STRIKER]);
    const { kept, redirected } = splitDamage(STRIKE, GUARDED, [GUARDED]);
    spawnCells(engine, [{ x: 3, y: 3, behaviors: GUARDIAN }]);

    stepOnce(engine);

    // La garde couvre les cases voisines, occupées ou non, pas la sienne.
    expect(guardAt(engine, 2, 2)).toEqual([GUARD_SHARE]);
    expect(guardAt(engine, 4, 4)).toEqual([GUARD_SHARE]);
    expect(guardAt(engine, 3, 3)).toEqual([]);
    expect(guardAt(engine, 1, 1)).toEqual([]);

    // Une alliée née après la garde est couverte comme les autres.
    spawnCells(engine, [
      { x: 2, y: 2 },
      { x: 4, y: 4, ...RED },
      // Frappent (2,2) et (4,4), toutes deux voisines du gardien.
      { x: 1, y: 2, behaviors: STRIKES, ...RED },
      { x: 3, y: 4, behaviors: STRIKES, ...RED },
    ]);
    stepOnce(engine);

    expect(redirected[0]).toBeGreaterThan(0);
    expect(lifeAt(engine, 2, 2)).toBe(FULL_LIFE - kept);
    expect(lifeAt(engine, 3, 3)).toBe(FULL_LIFE - redirected[0]!);
    // L'adversaire d'une case gardée encaisse seul.
    expect(lifeAt(engine, 4, 4)).toBe(FULL_LIFE - STRIKE);
  });

  it("kills a guardian its share leaves lifeless, and frees the cells it guarded", () => {
    const engine = createTestEngineWith([
      STRIKER,
      {
        id: "test-last-word",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onDeath: [
          {
            type: "modifier:add",
            target: { x: 0, y: 1 },
            key: "tombstone",
            attribute: "degrees",
            operation: "add",
            value: 1,
            lifetime: { type: "permanent" },
          },
        ],
      },
    ]);
    const { kept, redirected } = splitDamage(STRIKE, GUARDED, [GUARDED]);
    spawnCells(engine, [
      {
        x: 3,
        y: 3,
        // Sa première part l'achève.
        life: redirected[0]!,
        behaviors: [
          ...GUARDIAN,
          { behaviorId: "test-last-word", inheritanceRemaining: 0 },
        ],
      },
      { x: 2, y: 2 },
    ]);
    stepOnce(engine);
    expect(guardAt(engine, 2, 2)).toEqual([GUARD_SHARE]);

    spawnCells(engine, [{ x: 1, y: 2, behaviors: STRIKES, ...RED }]);
    stepOnce(engine);

    // Le gardien meurt du coup porté à sa voisine, crochets de mort compris.
    expect(livingPositions(engine)).toEqual(["1,2", "2,2"]);
    expect(modifierKeys(engine)).toEqual(["tombstone"]);
    expect(lifeAt(engine, 2, 2)).toBe(FULL_LIFE - kept);

    // Plus personne ne s'interpose : sa garde est tombée avec lui.
    expect(guardAt(engine, 2, 2)).toEqual([]);
    stepOnce(engine);
    expect(lifeAt(engine, 2, 2)).toBe(FULL_LIFE - kept - STRIKE);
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

  describe("spores", () => {
    /** Ce que porte une plante dotée du pouvoir Spore. */
    const SPORED = [toBehaviorInstance(SPORE_POWER.behavior)];
    /** Carte assez grande pour que toute la croix tienne autour du centre. */
    const SIZE = 2 * SPORE_DROP_RANGE + 3;
    const CENTER = { x: SPORE_DROP_RANGE + 1, y: SPORE_DROP_RANGE + 1 };

    /** Spores de la carte : `"x,y"` → équipe. */
    function spores(engine: GameEngine): Record<string, string> {
      const { board } = engine.state;
      return Object.fromEntries(
        [...board.spores.entries()].map(([index, { teamId }]) => [
          `${index % board.width},${Math.floor(index / board.width)}`,
          teamId,
        ]),
      );
    }

    function crossFrom(
      origin: { x: number; y: number },
      teamId: string,
      size: number,
    ): Record<string, string> {
      return Object.fromEntries(
        sporeDropOffsetsOf("square")
          .map(({ x, y }) => ({
            x: origin.x + x,
            y: origin.y + y,
          }))
          .filter(({ x, y }) => x >= 0 && y >= 0 && x < size && y < size)
          .map(({ x, y }) => [`${x},${y}`, teamId]),
      );
    }

    it("drops a spore of its team on every tile of the cross when a plant dies", () => {
      const engine = createTestEngine({ size: SIZE });
      spawnCells(engine, [{ ...CENTER, behaviors: SPORED, ...RED }]);
      stepWithoutCycle(engine);

      const result = killAt(engine, CENTER.x, CENTER.y);

      expect(livingPositions(engine)).toEqual([]);
      expect(spores(engine)).toEqual(crossFrom(CENTER, RED_TEAM_ID, SIZE));
      expect(Object.keys(spores(engine))).toHaveLength(
        sporeDropOffsetsOf("square").length,
      );
      expect(result.touchedSpores).toEqual(
        new Set(engine.state.board.spores.keys()),
      );
    });

    it("drops nothing outside the grid nor on a tile a cell holds", () => {
      const engine = createTestEngine({ size: SIZE });
      const corner = { x: 0, y: 0 };
      const [blocked] = sporeDropOffsetsOf("square")
        .map(({ x, y }) => ({
          x: corner.x + x,
          y: corner.y + y,
        }))
        .filter(({ x, y }) => x >= 0 && y >= 0);
      spawnCells(engine, [{ ...corner, behaviors: SPORED }, blocked!]);
      stepWithoutCycle(engine);

      killAt(engine, corner.x, corner.y);

      const expected = crossFrom(corner, BLUE_TEAM_ID, SIZE);
      delete expected[`${blocked!.x},${blocked!.y}`];
      expect(spores(engine)).toEqual(expected);
      expect(livingPositions(engine)).toEqual([`${blocked!.x},${blocked!.y}`]);
    });

    it("replaces the spore another team left on a tile of the cross", () => {
      const engine = createTestEngine({ size: SIZE });
      const [first] = sporeDropOffsetsOf("square");
      const tile = { x: CENTER.x + first!.x, y: CENTER.y + first!.y };
      dropSpore(engine.state.board, tile.x, tile.y, RED);
      spawnCells(engine, [{ ...CENTER, behaviors: SPORED }]);
      stepWithoutCycle(engine);

      killAt(engine, CENTER.x, CENTER.y);

      expect(spores(engine)[`${tile.x},${tile.y}`]).toBe(BLUE_TEAM_ID);
    });

    it("leaves no spore when the plant dies before its adult size", () => {
      const engine = createTestEngine({
        size: SIZE,
        gameData: { growthCycles: { ...NO_GROWTH_CYCLES, static: 5 } },
      });
      spawnCells(engine, [{ ...CENTER, behaviors: SPORED }]);
      stepWithoutCycle(engine);

      killAt(engine, CENTER.x, CENTER.y);

      expect(livingPositions(engine)).toEqual([]);
      expect(spores(engine)).toEqual({});
    });

    it("lets a birth of the same death take a tile: no spore under the newborn", () => {
      const [first] = sporeDropOffsetsOf("square");
      /** À sa mort, fait naître une cellule sur la première case de la croix. */
      const heir: CellBehaviorDefinition = {
        id: "test-heir",
        kind: "lifecycle.effects",
        inheritableScore: 0,
        onDeath: [
          { type: "spawn-essence", target: first!, essenceId: "static" },
        ],
      };
      const engine = createTestEngineWith([heir], { size: SIZE });
      const tile = { x: CENTER.x + first!.x, y: CENTER.y + first!.y };
      spawnCells(engine, [
        {
          ...CENTER,
          playerId: BLUE_PLAYER,
          // La naissance est décidée avant le dépôt : sa case est réservée.
          behaviors: [toBehaviorInstance(heir), ...SPORED],
        },
      ]);
      stepWithoutCycle(engine);

      killAt(engine, CENTER.x, CENTER.y);

      const expected = crossFrom(CENTER, BLUE_TEAM_ID, SIZE);
      delete expected[`${tile.x},${tile.y}`];
      expect(spores(engine)).toEqual(expected);
      expect(livingPositions(engine)).toEqual([`${tile.x},${tile.y}`]);
      // Née de l'effet d'une autre cellule.
      expect(cellAt(engine.state.board, tile.x, tile.y)!.origin).toBe("effect");
    });
  });
});

describe("lifecycleSystem, around a Silencer", () => {
  /** Ce que porte une cellule dotée de chaque pouvoir. */
  const SILENCER = [toBehaviorInstance(SILENCER_POWER.behavior)];
  const POISONED = [toBehaviorInstance(POISON_POWER.behavior)];
  const EXPLOSIVE = [toBehaviorInstance(EXPLOSIVE_POWER.behavior)];
  const SPORED = [toBehaviorInstance(SPORE_POWER.behavior)];
  /** Ce qu'un Silencer ajoute au silence de chaque case voisine. */
  const SILENCE = (() => {
    const [effect] = (SILENCER_POWER.behavior as LifecycleEffectsDefinition)
      .onBirth!;
    if (effect?.type !== "modifier:add") throw new Error("unexpected silence");
    return effect.value;
  })();
  /** Le Silencer des scénarios, et une case à côté de lui. */
  const CENTER = { x: 3, y: 3 };
  const BESIDE = { x: 4, y: 3 };
  /** À côté de `BESIDE`, hors de portée du Silencer. */
  const BEYOND = { x: 5, y: 3 };

  /** Parts de `silence` posées sur la case. */
  function silenceAt(engine: GameEngine, x: number, y: number): number[] {
    return modifiersAt(engine.state.attributes, x, y)
      .filter(({ attribute }) => attribute === "silence")
      .map(({ value }) => value);
  }

  /** Un Silencer adulte au centre, son silence déjà posé. */
  function silenced(engine: GameEngine): void {
    spawnCells(engine, [{ ...CENTER, behaviors: SILENCER }]);
    stepWithoutCycle(engine);
  }

  it("silences the tiles around it, taken or not, and not its own", () => {
    const engine = createTestEngine();

    silenced(engine);

    const { board } = engine.state;
    for (let y = 0; y < board.height; y++) {
      for (let x = 0; x < board.width; x++) {
        const around =
          Math.max(Math.abs(x - CENTER.x), Math.abs(y - CENTER.y)) === 1;
        expect(silenceAt(engine, x, y)).toEqual(around ? [SILENCE] : []);
      }
    }
  });

  it("silences as many tiles as a cell has neighbours, on hexagonal cells too", () => {
    const engine = createTestEngine({ map: { gridKind: "hex" } });

    silenced(engine);

    const { board } = engine.state;
    const silencedTiles = [];
    for (let y = 0; y < board.height; y++) {
      for (let x = 0; x < board.width; x++) {
        if (silenceAt(engine, x, y).length > 0) silencedTiles.push({ x, y });
      }
    }
    const grid = gridOf(board);
    expect(silencedTiles).toHaveLength(grid.neighborOffsets.length);
    expect(silencedTiles).toEqual(
      expect.arrayContaining(
        grid.neighborOffsets.map((offset) => grid.translate(CENTER, offset)),
      ),
    );
  });

  it.each([
    ["an enemy", RED],
    ["an ally", {}],
  ])(
    "takes the cycle power of %s beside it away, and gives it back once dead",
    (_, owner) => {
      const engine = createTestEngine();
      silenced(engine);
      spawnCells(engine, [
        { ...BESIDE, behaviors: POISONED, ...owner },
        { ...BEYOND },
      ]);

      stepOnce(engine);
      stepOnce(engine);

      // Le poison ne touche plus personne : ni sa voisine, ni le Silencer.
      expect(lifeAt(engine, BEYOND.x, BEYOND.y)).toBe(FULL_LIFE);
      expect(lifeAt(engine, CENTER.x, CENTER.y)).toBe(FULL_LIFE);

      // Le cycle où le Silencer meurt est encore silencieux.
      killAt(engine, CENTER.x, CENTER.y);
      expect(lifeAt(engine, CENTER.x, CENTER.y)).toBeNull();
      expect(silenceAt(engine, BESIDE.x, BESIDE.y)).toEqual([]);
      expect(lifeAt(engine, BEYOND.x, BEYOND.y)).toBe(FULL_LIFE);

      stepOnce(engine);
      expect(lifeAt(engine, BEYOND.x, BEYOND.y)).toBe(
        FULL_LIFE - POISON_DAMAGE,
      );
    },
  );

  it("leaves its power to a cell out of its reach", () => {
    const engine = createTestEngine();
    silenced(engine);
    spawnCells(engine, [{ ...BEYOND, behaviors: POISONED }, { ...BESIDE }]);

    stepOnce(engine);

    expect(lifeAt(engine, BESIDE.x, BESIDE.y)).toBe(FULL_LIFE - POISON_DAMAGE);
  });

  it("takes the death rattle of a cell beside it away", () => {
    const engine = createTestEngine();
    // Deux explosives, chacune avec un témoin : une seule à côté du Silencer.
    const FREE = { x: 0, y: 6 };
    const FREE_WITNESS = { x: 1, y: 6 };
    silenced(engine);
    spawnCells(engine, [
      { ...BESIDE, behaviors: EXPLOSIVE },
      { ...BEYOND },
      { ...FREE, behaviors: EXPLOSIVE },
      { ...FREE_WITNESS },
    ]);
    stepWithoutCycle(engine);

    const { board, plants } = engine.state;
    plants.condemned.add(indexOf(board, BESIDE.x, BESIDE.y));
    plants.condemned.add(indexOf(board, FREE.x, FREE.y));
    stepOnce(engine);

    expect(lifeAt(engine, BESIDE.x, BESIDE.y)).toBeNull();
    expect(lifeAt(engine, FREE.x, FREE.y)).toBeNull();
    expect(lifeAt(engine, BEYOND.x, BEYOND.y)).toBe(FULL_LIFE);
    expect(lifeAt(engine, CENTER.x, CENTER.y)).toBe(FULL_LIFE);
    expect(lifeAt(engine, FREE_WITNESS.x, FREE_WITNESS.y)).toBe(
      FULL_LIFE - EXPLOSIVE_DAMAGE,
    );
  });

  it("lets a silenced plant die without leaving a spore", () => {
    const size = 2 * SPORE_DROP_RANGE + 3;
    const center = { x: SPORE_DROP_RANGE + 1, y: SPORE_DROP_RANGE + 1 };
    const engine = createTestEngine({ size });
    spawnCells(engine, [
      { x: center.x - 1, y: center.y - 1, behaviors: SILENCER },
    ]);
    stepWithoutCycle(engine);
    spawnCells(engine, [{ ...center, behaviors: SPORED }]);
    stepWithoutCycle(engine);

    killAt(engine, center.x, center.y);

    expect(lifeAt(engine, center.x, center.y)).toBeNull();
    expect(engine.state.board.spores.size).toBe(0);
  });

  it("takes the heal away from the cell that gives it", () => {
    const HEALS = [toBehaviorInstance(HEAL_POWER.behavior)];
    const { every, amount } = HEAL;
    const hurt = FULL_LIFE - 3 * amount;
    const heal = (withSilencer: boolean) => {
      const engine = createTestEngine();
      if (withSilencer) silenced(engine);
      // La blessée est loin du Silencer : c'est le soigneur qui se tait.
      spawnCells(engine, [
        { ...BESIDE, behaviors: HEALS },
        { ...BEYOND, life: hurt },
      ]);
      for (let cycle = 0; cycle < every; cycle++) stepOnce(engine);
      return lifeAt(engine, BEYOND.x, BEYOND.y);
    };

    expect(heal(false)).toBe(hurt + amount);
    expect(heal(true)).toBe(hurt);
  });

  it("loses for good the battle cry of a cell that comes of age beside it", () => {
    const engine = createTestEngine();
    silenced(engine);
    spawnCells(engine, [{ ...BESIDE, behaviors: GUARDIAN }]);

    stepWithoutCycle(engine);
    expect(guardAt(engine, BEYOND.x, BEYOND.y)).toEqual([]);

    // Le Silencer mort, le Guardian a retrouvé sa voix, pas son cri de
    // guerre : il ne garde toujours personne.
    killAt(engine, CENTER.x, CENTER.y);
    stepOnce(engine);
    stepOnce(engine);
    expect(silenceAt(engine, BESIDE.x, BESIDE.y)).toEqual([]);
    expect(guardAt(engine, BEYOND.x, BEYOND.y)).toEqual([]);
  });

  it("takes away the birth effect an essence gives its cells, not only a card power", () => {
    if (TREE_AURA.type !== "modifier:add") throw new Error("unexpected aura");
    const engine = createTestEngine();
    silenced(engine);
    spawnCells(engine, [
      { ...BESIDE, essenceId: "tree" },
      { x: 0, y: 6, essenceId: "tree" },
    ]);

    stepWithoutCycle(engine);

    const auraAt = (x: number, y: number) =>
      modifiersAt(engine.state.attributes, x, y).filter(
        ({ key }) => key === TREE_AURA.key,
      );
    expect(auraAt(BEYOND.x, BEYOND.y)).toEqual([]);
    expect(auraAt(1, 6)).toHaveLength(1);
  });

  it("leaves in place what a cell had placed before being silenced", () => {
    // Le gardien garde son alliée de gauche ; le Silencer vient ensuite se
    // poser à sa droite, hors de portée de l'alliée et du frappeur.
    const GUARDIAN_AT = { x: 3, y: 3 };
    const ALLY = { x: 2, y: 3 };
    const engine = createTestEngineWith([STRIKER]);
    const { kept, redirected } = splitDamage(STRIKE, GUARDED, [GUARDED]);
    spawnCells(engine, [{ ...GUARDIAN_AT, behaviors: GUARDIAN }]);
    stepWithoutCycle(engine);
    spawnCells(engine, [{ x: 4, y: 3, behaviors: SILENCER }]);
    stepWithoutCycle(engine);
    expect(silenceAt(engine, GUARDIAN_AT.x, GUARDIAN_AT.y)).toEqual([SILENCE]);
    spawnCells(engine, [
      { ...ALLY },
      { x: 1, y: 3, behaviors: STRIKES, ...RED },
    ]);

    stepOnce(engine);

    expect(redirected[0]).toBeGreaterThan(0);
    expect(lifeAt(engine, ALLY.x, ALLY.y)).toBe(FULL_LIFE - kept);
    expect(lifeAt(engine, GUARDIAN_AT.x, GUARDIAN_AT.y)).toBe(
      FULL_LIFE - redirected[0]!,
    );
  });

  it("silences nothing while it grows, and everything around from its adult size on", () => {
    const growth = 3;
    const engine = createTestEngine({
      gameData: { growthCycles: { ...NO_GROWTH_CYCLES, static: growth } },
    });
    spawnCells(engine, [{ ...CENTER, behaviors: SILENCER }]);
    stepWithoutCycle(engine);

    for (let cycle = 1; cycle < growth; cycle++) {
      stepOnce(engine);
      expect(silenceAt(engine, BESIDE.x, BESIDE.y)).toEqual([]);
    }

    stepOnce(engine);
    expect(silenceAt(engine, BESIDE.x, BESIDE.y)).toEqual([SILENCE]);
  });

  it("lets two Silencers born together silence each other, both silences holding", () => {
    const engine = createTestEngine();
    spawnCells(engine, [
      { ...CENTER, behaviors: SILENCER },
      { ...BESIDE, behaviors: SILENCER },
    ]);

    stepWithoutCycle(engine);
    stepOnce(engine);

    expect(silenceAt(engine, CENTER.x, CENTER.y)).toEqual([SILENCE]);
    expect(silenceAt(engine, BESIDE.x, BESIDE.y)).toEqual([SILENCE]);
    // À côté des deux : chacun y a posé sa part.
    expect(silenceAt(engine, CENTER.x, CENTER.y - 1)).toEqual([
      SILENCE,
      SILENCE,
    ]);
    // À côté d'un seul.
    expect(silenceAt(engine, BEYOND.x, BEYOND.y)).toEqual([SILENCE]);
  });

  it("never lets a Silencer born beside another one silence anything", () => {
    const engine = createTestEngine();
    silenced(engine);
    spawnCells(engine, [{ ...BESIDE, behaviors: SILENCER }]);

    stepWithoutCycle(engine);
    stepOnce(engine);

    expect(silenceAt(engine, BEYOND.x, BEYOND.y)).toEqual([]);
    expect(silenceAt(engine, CENTER.x, CENTER.y)).toEqual([]);
    expect(silenceAt(engine, BESIDE.x, BESIDE.y)).toEqual([SILENCE]);
  });

  it("keeps a silenced tile silent while one of its two Silencers lives", () => {
    const engine = createTestEngine();
    // Deux Silencers hors de portée l'un de l'autre, une case entre eux.
    spawnCells(engine, [
      { x: 2, y: 3, behaviors: SILENCER },
      { x: 4, y: 3, behaviors: SILENCER },
    ]);
    stepWithoutCycle(engine);
    spawnCells(engine, [
      { x: 3, y: 3, behaviors: POISONED },
      { x: 3, y: 5 },
    ]);
    spawnCells(engine, [{ x: 3, y: 4 }]);

    killAt(engine, 2, 3);
    stepOnce(engine);
    expect(silenceAt(engine, 3, 3)).toEqual([SILENCE]);
    expect(lifeAt(engine, 3, 4)).toBe(FULL_LIFE);

    killAt(engine, 4, 3);
    stepOnce(engine);
    expect(silenceAt(engine, 3, 3)).toEqual([]);
    expect(lifeAt(engine, 3, 4)).toBe(FULL_LIFE - POISON_DAMAGE);
  });

  it("lets silenced cells live, be born and die as their essence says", () => {
    const engine = createTestEngine();
    const { attributes } = engine.state;
    // Un blinker dont chaque case, d'aujourd'hui et de demain, est silencée.
    const blinker = spawnCells(
      engine,
      [1, 2, 3].map((x) => ({ x, y: 2, essenceId: "game-of-life" })),
    );
    for (const { x, y } of [
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 2, y: 1 },
      { x: 2, y: 3 },
    ]) {
      addTileModifier(attributes, x, y, {
        key: "silencer",
        attribute: "silence",
        operation: "add",
        value: SILENCE,
        sourceLifeId: blinker[0]!.lifeId,
        sourceEssenceId: blinker[0]!.essenceId,
        sourceX: blinker[0]!.x,
        sourceY: blinker[0]!.y,
      });
    }

    stepOnce(engine);
    for (let i = 0; i < 2; i++) stepWithoutCycle(engine);
    expect(livingPositions(engine)).toEqual(["2,1", "2,2", "2,3"]);

    stepOnce(engine);
    for (let i = 0; i < 2; i++) stepWithoutCycle(engine);
    expect(livingPositions(engine)).toEqual(["1,2", "2,2", "3,2"]);
  });
});

describe("lifecycleSystem, when a cell appears", () => {
  const THORNS = [toBehaviorInstance(THORNBURST_POWER.behavior)];
  const CENTER = { x: 3, y: 3 };
  const BESIDE = { x: 4, y: 3 };
  const GROWTH_CYCLES = 3;
  const GROWING = {
    gameData: { growthCycles: { ...NO_GROWTH_CYCLES, static: GROWTH_CYCLES } },
  };
  const HIT = FULL_LIFE - THORNBURST_DAMAGE;

  /** De quoi survivre à tous les coups d'un test, quel que soit leur réglage. */
  const STURDY = {
    life: 10 * THORNBURST_DAMAGE,
    maximumLife: 10 * THORNBURST_DAMAGE,
  };

  /** Comportements que porte la cellule de cette case. */
  const carriedAt = (engine: GameEngine, { x, y }: { x: number; y: number }) =>
    cellAt(engine.state.board, x, y)!.behaviors.map(
      ({ behaviorId }) => behaviorId,
    );

  it.each([
    ["an ally", {}],
    ["an enemy", RED],
  ])("hurts %s beside it at once, and never again", (_, owner) => {
    const engine = createTestEngine();
    spawnCells(engine, [{ ...BESIDE, ...owner }]);
    stepWithoutCycle(engine);
    spawnCells(engine, [{ ...CENTER, behaviors: THORNS }]);

    const { touchedCells } = stepWithoutCycle(engine);

    expect(lifeAt(engine, BESIDE.x, BESIDE.y)).toBe(HIT);
    expect(lifeAt(engine, CENTER.x, CENTER.y)).toBe(FULL_LIFE);
    // Le pouvoir a servi : elle ne le porte plus.
    expect(carriedAt(engine, CENTER)).toEqual([]);
    expect(touchedCells).toContain(
      indexOf(engine.state.board, CENTER.x, CENTER.y),
    );
    stepWithoutCycle(engine);
    stepOnce(engine);
    expect(lifeAt(engine, BESIDE.x, BESIDE.y)).toBe(HIT);
  });

  it("does not wait for its adult size, unlike its birth effects", () => {
    const engine = createTestEngine(GROWING);
    const [witness] = spawnCells(engine, [
      BESIDE,
      {
        ...CENTER,
        behaviors: [...THORNS, toBehaviorInstance(VITALITY_POWER.behavior)],
      },
    ]);
    const before = witness!.reproductionPoints;

    stepWithoutCycle(engine);
    expect(witness!.life).toBe(HIT);
    expect(witness!.reproductionPoints).toBe(before);
    // Encore une pousse, elle n'a perdu que ce qui s'est déclenché.
    expect(carriedAt(engine, CENTER)).toEqual([VITALITY_POWER.behavior.id]);

    for (let cycle = 0; cycle < GROWTH_CYCLES; cycle++) stepOnce(engine);
    expect(witness!.life).toBe(HIT);
    expect(witness!.reproductionPoints).toBeGreaterThan(before);
  });

  it("happens to a cell the evolution gives birth to", () => {
    const engine = createTestEngine();
    // Le blinker : deux naissances, chacune voisine de ses trois parents.
    spawnCells(
      engine,
      [1, 2, 3].map((x) => ({
        x,
        y: 2,
        essenceId: "game-of-life",
        behaviors: THORNS,
        ...STURDY,
      })),
    );
    stepWithoutCycle(engine);
    const settled = lifeAt(engine, 2, 2)!;
    expect(carriedAt(engine, { x: 2, y: 2 })).toEqual([]);

    stepOnce(engine);

    const born = [...engine.state.board.cells.values()].filter(
      ({ origin }) => origin === "evolution",
    );
    expect(born).toHaveLength(2);
    expect(lifeAt(engine, 2, 2)).toBe(
      settled - born.length * THORNBURST_DAMAGE,
    );
    // Hérité de parents qui l'avaient perdu, il a servi à son tour.
    for (const cell of born) {
      expect(cell.behaviors).toEqual([]);
      expect(cell.bequest).toEqual(THORNS);
    }
  });

  it("happens to a cell grown on a spore", () => {
    const engine = createTestEngine();
    const [parent] = spawnCells(engine, [
      { ...CENTER, behaviors: THORNS, origin: "card" },
    ]);
    dropSpore(engine.state.board, BESIDE.x, BESIDE.y, parent!);

    stepWithoutCycle(engine);

    expect(cellAt(engine.state.board, BESIDE.x, BESIDE.y)!.origin).toBe(
      "spore",
    );
    expect(parent!.life).toBe(HIT);
  });

  it("happens to a cell grown on a spore by a plant that lost it growing up", () => {
    const engine = createTestEngine(GROWING);
    const [parent] = spawnCells(engine, [
      { ...CENTER, behaviors: THORNS, origin: "card" },
    ]);
    dropSpore(engine.state.board, BESIDE.x, BESIDE.y, parent!);
    stepWithoutCycle(engine);
    expect(parent!.behaviors).toEqual([]);

    for (let cycle = 0; cycle < GROWTH_CYCLES; cycle++) stepOnce(engine);

    expect(cellAt(engine.state.board, BESIDE.x, BESIDE.y)!.origin).toBe(
      "spore",
    );
    expect(parent!.life).toBe(HIT);
  });

  it("happens to a duplicated cell, the step after it takes its tile", () => {
    const engine = createTestEngine();
    const WITNESS = { x: BESIDE.x + 1, y: BESIDE.y };
    spawnCells(engine, [
      {
        ...CENTER,
        behaviors: [...THORNS, toBehaviorInstance(DUPLICATION_POWER.behavior)],
      },
      WITNESS,
      // Une seule case libre autour : une seule copie, que rien ne blesse.
      ...[
        { x: CENTER.x - 1, y: CENTER.y },
        { x: CENTER.x, y: CENTER.y - 1 },
        { x: CENTER.x, y: CENTER.y + 1 },
      ].map((at) => ({ ...at, ...STURDY })),
    ]);
    stepWithoutCycle(engine);
    expect(lifeAt(engine, WITNESS.x, WITNESS.y)).toBe(FULL_LIFE);

    killAt(engine, CENTER.x, CENTER.y);
    expect(cellAt(engine.state.board, BESIDE.x, BESIDE.y)!.origin).toBe(
      "effect",
    );
    expect(lifeAt(engine, WITNESS.x, WITNESS.y)).toBe(FULL_LIFE);

    expect(carriedAt(engine, BESIDE)).toContain(THORNBURST_POWER.behavior.id);

    stepWithoutCycle(engine);
    expect(lifeAt(engine, WITNESS.x, WITNESS.y)).toBe(HIT);
    expect(carriedAt(engine, BESIDE)).toEqual([DUPLICATION_POWER.behavior.id]);
  });

  it("passes on what it lost within the inheritance budget", () => {
    const brief: CellBehaviorDefinition = {
      id: "test-brief",
      kind: "lifecycle.effects",
      inheritableScore: 1,
      removeOnCast: true,
      onAppear: [{ type: "damage", target: { x: 0, y: -1 }, amount: 1 }],
    };
    const engine = createTestEngineWith([brief]);
    const [parent] = spawnCells(engine, [
      { ...CENTER, behaviors: [toBehaviorInstance(brief)] },
    ]);
    stepWithoutCycle(engine);
    const { behaviors } = matchContent(engine.state);
    const child = inheritBehaviorInstances(heritageOf(parent!), behaviors);

    expect(parent!.behaviors).toEqual([]);
    expect(child).toEqual([{ behaviorId: brief.id, inheritanceRemaining: 0 }]);
    // La petite-fille n'en a plus.
    expect(
      inheritBehaviorInstances(
        heritageOf({ behaviors: [], bequest: child }),
        behaviors,
      ),
    ).toEqual([]);
  });

  it("is lost for good on a silenced tile", () => {
    const engine = createTestEngine();
    const silencer = { x: CENTER.x - 1, y: CENTER.y };
    spawnCells(engine, [
      { ...silencer, behaviors: [toBehaviorInstance(SILENCER_POWER.behavior)] },
      BESIDE,
    ]);
    stepWithoutCycle(engine);
    spawnCells(engine, [{ ...CENTER, behaviors: THORNS }]);

    stepWithoutCycle(engine);
    expect(lifeAt(engine, BESIDE.x, BESIDE.y)).toBe(FULL_LIFE);
    // Muet, il est perdu quand même.
    expect(carriedAt(engine, CENTER)).toEqual([]);

    killAt(engine, silencer.x, silencer.y);
    stepOnce(engine);
    expect(lifeAt(engine, BESIDE.x, BESIDE.y)).toBe(FULL_LIFE);
  });

  it("sets off the death rattle of the neighbour it kills", () => {
    const engine = createTestEngine();
    const WITNESS = { x: BESIDE.x + 1, y: BESIDE.y };
    spawnCells(engine, [
      {
        ...BESIDE,
        life: THORNBURST_DAMAGE,
        behaviors: [toBehaviorInstance(EXPLOSIVE_POWER.behavior)],
      },
      WITNESS,
    ]);
    stepWithoutCycle(engine);
    spawnCells(engine, [{ ...CENTER, behaviors: THORNS }]);

    stepWithoutCycle(engine);

    expect(lifeAt(engine, BESIDE.x, BESIDE.y)).toBeNull();
    expect(lifeAt(engine, WITNESS.x, WITNESS.y)).toBe(
      FULL_LIFE - EXPLOSIVE_DAMAGE,
    );
    expect(lifeAt(engine, CENTER.x, CENTER.y)).toBe(
      FULL_LIFE - EXPLOSIVE_DAMAGE,
    );
  });

  it("strikes before births: a newborn it kills never gives its battle cry", () => {
    const engine = createTestEngine();
    const WITNESS = { x: BESIDE.x + 1, y: BESIDE.y };
    const [, witness] = spawnCells(engine, [
      {
        ...BESIDE,
        life: THORNBURST_DAMAGE,
        behaviors: [toBehaviorInstance(VITALITY_POWER.behavior)],
      },
      WITNESS,
      { ...CENTER, behaviors: THORNS },
    ]);
    const before = witness!.reproductionPoints;

    stepWithoutCycle(engine);

    expect(lifeAt(engine, BESIDE.x, BESIDE.y)).toBeNull();
    expect(witness!.reproductionPoints).toBe(before);
  });
});
