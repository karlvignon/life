import { describe, expect, it } from "vitest";
import type {
  ActiveModifierEntry,
  ActiveModifierRecord,
} from "@/shared/content/activeModifiers";
import { ATTRIBUTES } from "@/shared/content/attributes";
import { splitDamage } from "@/shared/content/effects";
import { cellAt, indexOf, type CellSeed, type CellState } from "../board/board";
import { createTestEngine, spawnCells, stepOnce } from "../Testing/fixtures";
import type { MatchState } from "../types";
import {
  applyEffect,
  applyModifierChange,
  expireModifiers,
  releaseCellModifiers,
  takeDepleted,
  type AttributeEffect,
  type EffectOutcome,
  type EffectSite,
  type EffectSource,
  type ModifierChange,
} from "./effects";
import {
  addCellModifier,
  addTileModifier,
  clearAttributes,
  modifiersAt,
  modifiersOfCell,
} from "./modifiers";

const WIDTH = 5;

const SOURCE: EffectSource = {
  lifeId: "life:source",
  essenceId: "static",
  x: 0,
  y: 0,
};
const OTHER: EffectSource = { ...SOURCE, lifeId: "life:other" };
/** Aucune cellule source : l'effet vient du monde. */
const THE_WORLD = undefined;

function setup() {
  const engine = createTestEngine({ size: WIDTH });
  const { state } = engine;
  /** Poses et retraits demandés, pas encore appliqués. */
  const pending: ModifierChange[] = [];

  return {
    engine,
    state,
    spawn: (cell: Partial<CellSeed> = {}): CellState => {
      const [created] = spawnCells(engine, [
        {
          x: 1,
          y: 1,
          life: 60,
          maximumLife: 100,
          reproductionPoints: 10,
          ...cell,
        },
      ]);
      return created!;
    },
    apply: (
      effect: AttributeEffect,
      site: EffectSite,
      source?: EffectSource,
    ): EffectOutcome => {
      const outcome = applyEffect(state, effect, site, source);
      if (outcome.change) pending.push(outcome.change);
      return outcome;
    },
    /** Fin de la résolution : les modificateurs en attente s'appliquent. */
    flush: (): void => {
      for (const change of pending.splice(0)) {
        applyModifierChange(state, change);
      }
    },
    /** La case de la cellule, et la cellule elle-même. */
    siteOf: (cell: CellState, x = 1, y = 1): EffectSite => ({ x, y, cell }),
    entriesOf: (cell: CellState): ActiveModifierEntry[] =>
      [...state.attributes.modifiers.values()].filter(
        ({ target }) => target.kind === "cell" && target.lifeId === cell.lifeId,
      ),
    setCycle: (cycle: number): void => {
      state.clock.cycle = cycle;
    },
  };
}

/** Part d'un coup que le gardien des tests détourne : sous le plafond. */
const GUARD = ATTRIBUTES.guard.maximum / 2;

/** `guardian` garde la case de `cell`. */
function guards(
  state: MatchState,
  guardian: Readonly<CellState>,
  cell: Readonly<CellState>,
): void {
  addTileModifier(state.attributes, cell.x, cell.y, {
    key: "guardian",
    attribute: "guard",
    operation: "add",
    value: GUARD,
    sourceLifeId: guardian.lifeId,
    sourceEssenceId: guardian.essenceId,
    sourceX: guardian.x,
    sourceY: guardian.y,
  });
}

const maximumLife = (
  operation: "add" | "percent",
  value: number,
  lifetime?: Extract<AttributeEffect, { type: "modifier:add" }>["lifetime"],
): AttributeEffect => ({
  type: "modifier:add",
  key: "vigour",
  attribute: "maximumLife",
  operation,
  value,
  lifetime,
});

describe("applyEffect", () => {
  it("applies a hit and reports what it did, to whom and why", () => {
    const { spawn, apply, siteOf } = setup();
    const cell = spawn();
    const effect: AttributeEffect = { type: "damage", amount: 15 };

    expect(apply(effect, siteOf(cell), SOURCE)).toEqual({
      applied: true,
      magnitude: 15,
      lethal: false,
    });
    expect(cell.life).toBe(45);
  });

  it("reports a lethal hit and leaves the death to its caller", () => {
    const { state, spawn, apply, siteOf } = setup();
    const cell = spawn();

    expect(
      apply({ type: "damage", amount: 100 }, siteOf(cell), SOURCE),
    ).toMatchObject({ applied: true, magnitude: 100, lethal: true });
    expect(cell.life).toBe(0);
    expect(cellAt(state.board, 1, 1)).toBe(cell);
  });

  it("diverts a cell's hit to the guardian, and reports the guardian it leaves lifeless", () => {
    const { state, spawn, apply, siteOf } = setup();
    const light = splitDamage(8, GUARD, [GUARD]);
    const heavy = splitDamage(20, GUARD, [GUARD]);
    // Il survit à sa première part, pas à la seconde.
    const life = light.redirected[0]! + heavy.redirected[0]! / 2;
    const cell = spawn();
    const guardian = spawn({ x: 2, y: 1, life });
    guards(state, guardian, cell);

    // Le monde frappe : personne ne s'interpose.
    expect(
      apply({ type: "damage", amount: 4 }, siteOf(cell), THE_WORLD),
    ).toEqual({ applied: true, magnitude: 4, lethal: false });
    expect(guardian.life).toBe(life);

    // Une cellule frappe : le gardien prend sa part, et y survit.
    expect(apply({ type: "damage", amount: 8 }, siteOf(cell), SOURCE)).toEqual({
      applied: true,
      magnitude: light.kept,
      lethal: false,
    });
    expect(guardian.life).toBe(life - light.redirected[0]!);
    expect(guardian.life).toBeGreaterThan(0);

    // Sa part l'achève : sa mort revient à l'appelant, comme celle de la cible.
    expect(apply({ type: "damage", amount: 20 }, siteOf(cell), SOURCE)).toEqual(
      {
        applied: true,
        magnitude: heavy.kept,
        lethal: false,
        collateral: [guardian],
      },
    );
    expect(guardian.life).toBe(0);
    expect(cellAt(state.board, guardian.x, guardian.y)).toBe(guardian);
    expect(cell.life).toBe(60 - 4 - light.kept - heavy.kept);
  });

  it("counts a hit only the guardian felt as applied", () => {
    const { state, spawn, apply, siteOf } = setup();
    const immune = spawn({ x: 3, y: 3, essenceId: "fixture" });
    const guardian = spawn({ x: 2, y: 3 });
    guards(state, guardian, immune);
    const { redirected } = splitDamage(20, GUARD, [GUARD]);

    expect(
      apply({ type: "damage", amount: 20 }, siteOf(immune, 3, 3), SOURCE),
    ).toEqual({ applied: true, magnitude: 0, lethal: false });
    expect(immune.life).toBe(60);
    expect(redirected[0]).toBeGreaterThan(0);
    expect(guardian.life).toBe(60 - redirected[0]!);
  });

  it("changes nothing on an absorbed hit, an empty tile or outside the grid", () => {
    const { spawn, apply, siteOf } = setup();
    const cell = spawn();
    const immune = spawn({ x: 3, y: 3, essenceId: "fixture" });
    const hit: AttributeEffect = { type: "damage", amount: 20 };

    expect(apply(hit, siteOf(immune, 3, 3), SOURCE)).toMatchObject({
      applied: false,
      magnitude: 0,
      lethal: false,
    });
    expect(apply(hit, { x: 4, y: 4 }, SOURCE).applied).toBe(false);
    expect(apply(hit, siteOf(cell, -1, 0), SOURCE).applied).toBe(false);
    expect(cell.life).toBe(60);
  });

  it("caps a heal and an added life at the maximum life", () => {
    const { spawn, apply, siteOf } = setup();
    const cell = spawn();

    expect(
      apply({ type: "heal", amount: 500 }, siteOf(cell), SOURCE),
    ).toMatchObject({ applied: true, magnitude: 40 });
    // Déjà pleine : l'effet ne change rien, et le dit.
    expect(
      apply(
        { type: "attribute:add", attribute: "life", value: 10 },
        siteOf(cell),
        THE_WORLD,
      ),
    ).toMatchObject({ applied: false, magnitude: 0 });
    expect(cell.life).toBe(100);
  });

  it("places a modifier at the end of the phase: on a tile, or on its cell", () => {
    const { state, spawn, apply, flush, siteOf } = setup();
    const cell = spawn();
    const shade: AttributeEffect = {
      type: "modifier:add",
      key: "shade",
      attribute: "degrees",
      operation: "add",
      value: -2,
    };

    // Attribut de case : la case suffit, même vide.
    expect(apply(shade, { x: 2, y: 2 }, SOURCE).applied).toBe(true);
    // Attribut de cellule : sans cellule, rien à modifier.
    expect(apply(maximumLife("add", 20), { x: 2, y: 2 }, SOURCE).applied).toBe(
      false,
    );
    expect(apply(maximumLife("add", 20), siteOf(cell), SOURCE).applied).toBe(
      true,
    );
    expect(state.attributes.modifiers.size).toBe(0);

    flush();
    expect(modifiersAt(state.attributes, 2, 2)).toEqual([
      {
        key: "shade",
        attribute: "degrees",
        operation: "add",
        value: -2,
        sourceLifeId: SOURCE.lifeId,
        sourceEssenceId: SOURCE.essenceId,
        sourceX: SOURCE.x,
        sourceY: SOURCE.y,
      },
    ]);
    expect(modifiersOfCell(state.attributes, cell.lifeId)).toHaveLength(1);
  });

  it("refuses a modifier nobody placed", () => {
    const { spawn, apply, siteOf } = setup();
    const cell = spawn();

    expect(() =>
      apply(maximumLife("add", 20), siteOf(cell), THE_WORLD),
    ).toThrow("needs the cell that places it");
  });

  it("never stacks a modifier with itself: placed again, it restarts its duration", () => {
    const { spawn, apply, flush, siteOf, entriesOf, setCycle } = setup();
    const cell = spawn();
    const timed = maximumLife("add", 20, { type: "cycles", duration: 2 });

    const placeAt = (cycle: number): void => {
      setCycle(cycle);
      apply(timed, siteOf(cell), SOURCE);
      flush();
    };

    placeAt(1);
    expect(entriesOf(cell)).toMatchObject([{ expiresAfterCycle: 3 }]);
    placeAt(3);
    expect(entriesOf(cell)).toMatchObject([{ expiresAfterCycle: 5 }]);

    // Une autre source se cumule avec la première.
    apply(timed, siteOf(cell), OTHER);
    flush();
    expect(entriesOf(cell)).toHaveLength(2);
  });

  it("takes life back when a modifier lowers the maximum life, for good", () => {
    const { spawn, apply, flush, siteOf } = setup();
    const cell = spawn({ life: 90 });

    apply(maximumLife("percent", -0.5), siteOf(cell), SOURCE);
    // Posé en fin de phase : rien n'a encore bougé.
    expect(cell.life).toBe(90);
    flush();
    expect(cell.life).toBe(50);

    // Le retirer rend la vie maximale, pas la vie perdue.
    apply({ type: "modifier:remove", key: "vigour" }, siteOf(cell), SOURCE);
    flush();
    expect(cell).toMatchObject({ life: 50, maximumLife: 100 });
  });

  it("removes only the modifiers of its source unless told otherwise", () => {
    const { state, apply, flush } = setup();
    const site = { x: 2, y: 2 };
    const shade: AttributeEffect = {
      type: "modifier:add",
      key: "shade",
      attribute: "degrees",
      operation: "add",
      value: -2,
      lifetime: { type: "permanent" },
    };
    apply(shade, site, SOURCE);
    apply(shade, site, OTHER);
    flush();
    expect(modifiersAt(state.attributes, 2, 2)).toHaveLength(2);

    apply({ type: "modifier:remove", key: "shade" }, site, SOURCE);
    flush();
    expect(
      modifiersAt(state.attributes, 2, 2).map(
        ({ sourceLifeId }) => sourceLifeId,
      ),
    ).toEqual([OTHER.lifeId]);

    apply(
      { type: "modifier:remove", key: "shade", source: "any" },
      site,
      THE_WORLD,
    );
    flush();
    expect(modifiersAt(state.attributes, 2, 2)).toEqual([]);
  });

  it("settles the cells a dying source was sustaining", () => {
    const { state, spawn, apply, flush, siteOf } = setup();
    const cell = spawn({ life: 100 });
    apply(maximumLife("add", 50), siteOf(cell), SOURCE);
    flush();
    apply({ type: "heal", amount: 500 }, siteOf(cell), SOURCE);
    expect(cell.life).toBe(150);
    state.board.touched.clear();

    releaseCellModifiers(state, SOURCE.lifeId);

    expect(cell.life).toBe(100);
    expect(state.board.touched).toEqual(
      new Set([indexOf(state.board, cell.x, cell.y)]),
    );
  });

  it("settles a cell when the modifier that raised its maximum life expires", () => {
    const { state, spawn, apply, flush, siteOf, setCycle } = setup();
    setCycle(1);
    const cell = spawn({ life: 100 });
    apply(
      maximumLife("add", 50, { type: "cycles", duration: 2 }),
      siteOf(cell),
      SOURCE,
    );
    flush();
    apply({ type: "heal", amount: 500 }, siteOf(cell), SOURCE);

    // Dernier cycle où il agit : rien ne tombe.
    setCycle(3);
    expireModifiers(state);
    expect(cell.life).toBe(150);
    setCycle(4);
    expireModifiers(state);
    expect(cell.life).toBe(100);
  });

  it("notes as depleted a cell an invariant left without life", () => {
    const { state, spawn, apply, flush, siteOf } = setup();
    const cell = spawn();

    const outcome = apply(maximumLife("percent", -1), siteOf(cell), SOURCE);
    // Aucun coup n'a été porté : l'effet lui-même n'est pas mortel.
    expect(outcome.lethal).toBe(false);
    flush();

    expect(cell.life).toBe(0);
    // Un signal périmé (cellule encore en vie) n'est pas rendu.
    const alive = spawn({ x: 0, y: 0 });
    state.attributes.depleted.set(alive.lifeId, indexOf(state.board, 0, 0));
    expect(takeDepleted(state)).toEqual([cell]);
    expect(takeDepleted(state)).toEqual([]);
  });
});

describe("Attributes cleanup", () => {
  const shieldBy = (source: CellState): ActiveModifierRecord => ({
    key: "shield",
    attribute: "maximumLife",
    operation: "add",
    value: 10,
    sourceLifeId: source.lifeId,
    sourceEssenceId: source.essenceId,
    sourceX: source.x,
    sourceY: source.y,
  });

  /** Modificateur de case : il change la météo ressentie à cet endroit. */
  const warmthBy = (source: CellState): ActiveModifierRecord => ({
    ...shieldBy(source),
    key: "warmth",
    attribute: "degrees",
  });

  it("releases what a cell carried and what it sustained when it disappears", () => {
    const { engine, state, spawn } = setup();
    const { attributes, board } = state;
    const source = spawn({ x: 0, y: 0 });
    const neighbour = spawn({ x: 1, y: 0 });
    const shield = shieldBy(source);
    const warmth = warmthBy(source);
    addCellModifier(attributes, source.lifeId, { ...shield, key: "own" });
    addCellModifier(attributes, neighbour.lifeId, shield, {
      sourceLifeId: source.lifeId,
    });
    addTileModifier(attributes, 3, 3, warmth, { sourceLifeId: source.lifeId });
    // Sans lien avec la vie de la source : il lui survit.
    addTileModifier(attributes, 4, 4, warmth);

    // Personne ne demande le nettoyage : la règle de mort suffit.
    state.plants.condemned.add(indexOf(board, source.x, source.y));
    stepOnce(engine);

    expect(cellAt(board, source.x, source.y)).toBeUndefined();
    expect(modifiersOfCell(attributes, source.lifeId)).toEqual([]);
    expect(modifiersOfCell(attributes, neighbour.lifeId)).toEqual([]);
    expect(modifiersAt(attributes, 3, 3)).toEqual([]);
    expect(modifiersAt(attributes, 4, 4)).toEqual([warmth]);
  });

  it("clears every modifier and pending change on demand", () => {
    const { state, spawn } = setup();
    const { attributes, board } = state;
    const cell = spawn();
    addTileModifier(attributes, 1, 1, warmthBy(cell));
    addCellModifier(attributes, cell.lifeId, shieldBy(cell));
    attributes.depleted.set(cell.lifeId, indexOf(board, cell.x, cell.y));

    clearAttributes(attributes);

    expect(attributes.modifiers.size).toBe(0);
    expect(attributes.depleted.size).toBe(0);
  });
});
