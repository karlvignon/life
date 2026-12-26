import { describe, expect, it } from "vitest";
import type {
  ActiveModifierEntry,
  ActiveModifierRecord,
} from "@/shared/content/activeModifiers";
import {
  addCellModifier,
  addTileModifier,
  clearAttributes,
  createAttributes,
  modifiersAt,
  modifiersOfCell,
  removeBoundToSource,
  removeCarriedBy,
  removeCellModifier,
  removeExpired,
  removeTileModifier,
  type AttributesState,
} from "./modifiers";

const record = (
  overrides: Partial<ActiveModifierRecord> = {},
): ActiveModifierRecord => ({
  key: "aura",
  attribute: "degrees",
  operation: "add",
  value: -2,
  sourceLifeId: "life:1",
  sourceEssenceId: "tree",
  sourceX: 0,
  sourceY: 0,
  ...overrides,
});

const shield = (overrides: Partial<ActiveModifierRecord> = {}) =>
  record({
    key: "shield",
    attribute: "damageResistance",
    operation: "add",
    value: 0.5,
    ...overrides,
  });

const keys = (records: ReadonlyArray<ActiveModifierRecord>) =>
  records.map(({ key }) => key);

/** Entrées dans l'ordre de pose : ce que lit qui observe l'état. */
const entriesOf = (attributes: AttributesState): ActiveModifierEntry[] => [
  ...attributes.modifiers.values(),
];

const entriesAt = (attributes: AttributesState, x: number, y: number) =>
  entriesOf(attributes).filter(
    ({ target }) => target.kind === "tile" && target.x === x && target.y === y,
  );

const entriesOfCell = (attributes: AttributesState, lifeId: string) =>
  entriesOf(attributes).filter(
    ({ target }) => target.kind === "cell" && target.lifeId === lifeId,
  );

describe("modifier store", () => {
  it("keeps tile and cell modifiers apart, in the order they were added", () => {
    const attributes = createAttributes();
    addTileModifier(attributes, 2, 3, record({ key: "first" }));
    addTileModifier(attributes, 2, 3, record({ key: "second" }));
    addTileModifier(attributes, 3, 2, record({ key: "elsewhere" }));
    addCellModifier(attributes, "life:7", shield());

    expect(keys(modifiersAt(attributes, 2, 3))).toEqual(["first", "second"]);
    expect(keys(modifiersAt(attributes, 3, 2))).toEqual(["elsewhere"]);
    expect(modifiersAt(attributes, 0, 0)).toEqual([]);
    expect(keys(modifiersOfCell(attributes, "life:7"))).toEqual(["shield"]);
    expect(modifiersOfCell(attributes, "life:8")).toEqual([]);
    expect(attributes.modifiers.size).toBe(4);
  });

  it("refuses an attribute on the wrong kind of target", () => {
    const attributes = createAttributes();
    expect(() => addTileModifier(attributes, 0, 0, shield())).toThrow(
      RangeError,
    );
    expect(() => addCellModifier(attributes, "life:1", record())).toThrow(
      RangeError,
    );
    expect(attributes.modifiers.size).toBe(0);
  });

  it("removes a name from a target, for one author or for all", () => {
    const attributes = createAttributes();
    addTileModifier(attributes, 1, 1, record({ sourceLifeId: "life:1" }));
    // Posé par une autre cellule, et sans lien avec sa vie.
    addTileModifier(attributes, 1, 1, record({ sourceLifeId: "life:2" }));
    addTileModifier(
      attributes,
      1,
      1,
      record({ key: "other", sourceLifeId: "life:1" }),
    );
    addCellModifier(attributes, "life:9", shield({ sourceLifeId: "life:1" }));
    addCellModifier(attributes, "life:9", shield({ sourceLifeId: "life:2" }));

    removeTileModifier(attributes, 1, 1, "aura", "life:1");
    expect(
      modifiersAt(attributes, 1, 1).map(({ sourceLifeId }) => sourceLifeId),
    ).toEqual(["life:2", "life:1"]);
    removeTileModifier(attributes, 1, 1, "aura");
    expect(keys(modifiersAt(attributes, 1, 1))).toEqual(["other"]);

    removeCellModifier(attributes, "life:9", "shield", "life:2");
    expect(
      modifiersOfCell(attributes, "life:9").map(
        ({ sourceLifeId }) => sourceLifeId,
      ),
    ).toEqual(["life:1"]);
    removeCellModifier(attributes, "life:9", "shield");
    expect(modifiersOfCell(attributes, "life:9")).toEqual([]);
  });

  it("drops the modifiers bound to a dead source, and only those", () => {
    const attributes = createAttributes();
    addTileModifier(attributes, 1, 1, record({ key: "bound" }), {
      sourceLifeId: "life:1",
    });
    addTileModifier(attributes, 1, 1, record({ key: "left-behind" }));
    addCellModifier(attributes, "life:9", shield({ key: "bound-shield" }), {
      sourceLifeId: "life:1",
    });
    addCellModifier(attributes, "life:9", shield({ key: "other-source" }), {
      sourceLifeId: "life:2",
    });

    removeBoundToSource(attributes, "life:1");

    expect(keys(modifiersAt(attributes, 1, 1))).toEqual(["left-behind"]);
    expect(keys(modifiersOfCell(attributes, "life:9"))).toEqual([
      "other-source",
    ]);
  });

  it("drops the modifiers a dead cell was carrying", () => {
    const attributes = createAttributes();
    addCellModifier(attributes, "life:9", shield());
    addCellModifier(attributes, "life:10", shield());
    addTileModifier(attributes, 1, 1, record());

    removeCarriedBy(attributes, "life:9");

    expect(modifiersOfCell(attributes, "life:9")).toEqual([]);
    expect(modifiersOfCell(attributes, "life:10")).toHaveLength(1);
    expect(modifiersAt(attributes, 1, 1)).toHaveLength(1);
  });

  it("expires a modifier once its last cycle is over", () => {
    const attributes = createAttributes();
    addTileModifier(attributes, 1, 1, record({ key: "timed" }), {
      expiresAfterCycle: 5,
    });
    addCellModifier(attributes, "life:9", shield({ key: "timed-shield" }), {
      expiresAfterCycle: 5,
    });
    addTileModifier(attributes, 1, 1, record({ key: "forever" }));

    removeExpired(attributes, 5);
    expect(attributes.modifiers.size).toBe(3);
    removeExpired(attributes, 6);
    expect(keys(modifiersAt(attributes, 1, 1))).toEqual(["forever"]);
    expect(modifiersOfCell(attributes, "life:9")).toEqual([]);
  });

  it("refuses to expire before a negative cycle", () => {
    const attributes = createAttributes();
    expect(() => removeExpired(attributes, -1)).toThrow(RangeError);
  });

  it("empties itself on clear", () => {
    const attributes = createAttributes();
    addTileModifier(attributes, 1, 1, record(), { sourceLifeId: "life:1" });
    addCellModifier(attributes, "life:9", shield());

    clearAttributes(attributes);

    expect(attributes.modifiers.size).toBe(0);
    expect(modifiersAt(attributes, 1, 1)).toEqual([]);
    expect(entriesOf(attributes)).toEqual([]);
  });

  it("survives a JSON round trip: its state is plain data", () => {
    const attributes = createAttributes();
    addTileModifier(attributes, 1, 1, record({ key: "bound" }), {
      sourceLifeId: "life:1",
    });
    addTileModifier(attributes, 4, 0, record({ key: "timed" }), {
      expiresAfterCycle: 5,
    });
    addCellModifier(attributes, "life:9", shield(), { sourceLifeId: "life:2" });
    // Un trou dans les rangs : l'ordre de pose doit quand même survivre.
    removeTileModifier(attributes, 4, 0, "timed");
    addTileModifier(attributes, 1, 1, record({ key: "late" }));

    // Les entrées, unité de sérialisation, passent par du JSON sans perte.
    const entries = entriesOf(attributes);
    expect(JSON.parse(JSON.stringify(entries))).toEqual(entries);

    // L'état entier se recopie tel quel, index compris.
    const restored = structuredClone(attributes);
    expect(restored).toEqual(attributes);
    expect(keys(modifiersAt(restored, 1, 1))).toEqual(["bound", "late"]);
    expect(keys(modifiersOfCell(restored, "life:9"))).toEqual(["shield"]);

    // Les index sont recopiés : les durées de vie jouent encore.
    removeBoundToSource(restored, "life:1");
    expect(keys(modifiersAt(restored, 1, 1))).toEqual(["late"]);
    removeBoundToSource(restored, "life:2");
    expect(modifiersOfCell(restored, "life:9")).toEqual([]);

    // Et la numérotation reprend après le dernier rang recopié.
    const before = Math.max(...entries.map(({ id }) => id));
    addTileModifier(restored, 0, 0, record());
    expect(Math.max(...restored.modifiers.keys())).toBe(before + 1);

    // La copie ne partage rien avec l'original.
    expect(keys(modifiersAt(attributes, 1, 1))).toEqual(["bound", "late"]);
  });

  it("replaces a modifier its source places again, with its new duration", () => {
    const attributes = createAttributes();
    addTileModifier(attributes, 1, 1, record(), { expiresAfterCycle: 3 });
    addTileModifier(attributes, 1, 1, record({ value: -5 }), {
      expiresAfterCycle: 9,
    });
    addCellModifier(attributes, "life:7", shield());
    addCellModifier(attributes, "life:7", shield());

    // Jamais cumulé avec lui-même : la dernière pose fait foi.
    expect(modifiersAt(attributes, 1, 1).map(({ value }) => value)).toEqual([
      -5,
    ]);
    expect(modifiersOfCell(attributes, "life:7")).toHaveLength(1);
    expect(attributes.modifiers.size).toBe(2);
    // L'ancienne échéance ne le fait plus tomber.
    expect(removeExpired(attributes, 4)).toEqual([]);
    expect(removeExpired(attributes, 10)).toHaveLength(1);
  });

  it("cumulates two sources, two names or two targets", () => {
    const attributes = createAttributes();
    addTileModifier(attributes, 1, 1, record());
    addTileModifier(attributes, 1, 1, record({ sourceLifeId: "life:2" }));
    addTileModifier(attributes, 1, 1, record({ key: "other" }));
    addTileModifier(attributes, 2, 1, record());

    expect(modifiersAt(attributes, 1, 1)).toHaveLength(3);
    expect(modifiersAt(attributes, 2, 1)).toHaveLength(1);
  });

  it("exposes its entries with their deadline, for whoever observes them", () => {
    const attributes = createAttributes();
    addTileModifier(attributes, 1, 1, record(), { expiresAfterCycle: 3 });
    addCellModifier(attributes, "life:7", shield());

    expect(entriesAt(attributes, 1, 1)).toMatchObject([
      { target: { kind: "tile", x: 1, y: 1 }, expiresAfterCycle: 3 },
    ]);
    expect(entriesOfCell(attributes, "life:7")).toMatchObject([
      { modifier: { key: "shield" }, expiresAfterCycle: null },
    ]);
    expect(entriesAt(attributes, 0, 0)).toEqual([]);
  });
});
