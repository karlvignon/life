import { describe, expect, it } from "vitest";
import type { ActiveModifierRecord } from "../Types/ActiveModifier.type";
import { ModifierStore } from "./ModifierStore.resource";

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

describe("ModifierStore", () => {
  it("keeps tile and cell modifiers apart, in the order they were added", () => {
    const store = new ModifierStore();
    store.addAt(2, 3, record({ key: "first" }));
    store.addAt(2, 3, record({ key: "second" }));
    store.addAt(3, 2, record({ key: "elsewhere" }));
    store.addToCell("life:7", shield());

    expect(keys(store.getAt(2, 3))).toEqual(["first", "second"]);
    expect(keys(store.getAt(3, 2))).toEqual(["elsewhere"]);
    expect(store.getAt(0, 0)).toEqual([]);
    expect(keys(store.getForCell("life:7"))).toEqual(["shield"]);
    expect(store.getForCell("life:8")).toEqual([]);
    expect(store.size).toBe(4);
  });

  it("refuses an attribute on the wrong kind of target", () => {
    const store = new ModifierStore();
    expect(() => store.addAt(0, 0, shield())).toThrow(RangeError);
    expect(() => store.addToCell("life:1", record())).toThrow(RangeError);
    expect(store.size).toBe(0);
  });

  it("removes a name from a target, for one author or for all", () => {
    const store = new ModifierStore();
    store.addAt(1, 1, record({ sourceLifeId: "life:1" }));
    // Posé par une autre cellule, et sans lien avec sa vie.
    store.addAt(1, 1, record({ sourceLifeId: "life:2" }));
    store.addAt(1, 1, record({ key: "other", sourceLifeId: "life:1" }));
    store.addToCell("life:9", shield({ sourceLifeId: "life:1" }));
    store.addToCell("life:9", shield({ sourceLifeId: "life:2" }));

    store.removeAt(1, 1, "aura", "life:1");
    expect(store.getAt(1, 1).map(({ sourceLifeId }) => sourceLifeId)).toEqual([
      "life:2",
      "life:1",
    ]);
    store.removeAt(1, 1, "aura");
    expect(keys(store.getAt(1, 1))).toEqual(["other"]);

    store.removeFromCell("life:9", "shield", "life:2");
    expect(
      store.getForCell("life:9").map(({ sourceLifeId }) => sourceLifeId),
    ).toEqual(["life:1"]);
    store.removeFromCell("life:9", "shield");
    expect(store.getForCell("life:9")).toEqual([]);
  });

  it("drops the modifiers bound to a dead source, and only those", () => {
    const store = new ModifierStore();
    store.addAt(1, 1, record({ key: "bound" }), { sourceLifeId: "life:1" });
    store.addAt(1, 1, record({ key: "left-behind" }));
    store.addToCell("life:9", shield({ key: "bound-shield" }), {
      sourceLifeId: "life:1",
    });
    store.addToCell("life:9", shield({ key: "other-source" }), {
      sourceLifeId: "life:2",
    });

    store.removeSource("life:1");

    expect(keys(store.getAt(1, 1))).toEqual(["left-behind"]);
    expect(keys(store.getForCell("life:9"))).toEqual(["other-source"]);
  });

  it("drops the modifiers a dead cell was carrying", () => {
    const store = new ModifierStore();
    store.addToCell("life:9", shield());
    store.addToCell("life:10", shield());
    store.addAt(1, 1, record());

    store.removeCell("life:9");

    expect(store.getForCell("life:9")).toEqual([]);
    expect(store.getForCell("life:10")).toHaveLength(1);
    expect(store.getAt(1, 1)).toHaveLength(1);
  });

  it("expires a modifier once its last cycle is over", () => {
    const store = new ModifierStore();
    store.addAt(1, 1, record({ key: "timed" }), { expiresAfterCycle: 5 });
    store.addToCell("life:9", shield({ key: "timed-shield" }), {
      expiresAfterCycle: 5,
    });
    store.addAt(1, 1, record({ key: "forever" }));

    store.expireBeforeCycle(5);
    expect(store.size).toBe(3);
    store.expireBeforeCycle(6);
    expect(keys(store.getAt(1, 1))).toEqual(["forever"]);
    expect(store.getForCell("life:9")).toEqual([]);
    expect(() => store.expireBeforeCycle(-1)).toThrow(RangeError);
  });

  it("empties itself on clear", () => {
    const store = new ModifierStore();
    store.addAt(1, 1, record(), { sourceLifeId: "life:1" });
    store.addToCell("life:9", shield());

    store.clear();

    expect(store.size).toBe(0);
    expect(store.getAt(1, 1)).toEqual([]);
    expect(store.snapshot()).toEqual([]);
  });

  it("survives a JSON round trip: its state is plain data", () => {
    const store = new ModifierStore();
    store.addAt(1, 1, record({ key: "bound" }), { sourceLifeId: "life:1" });
    store.addAt(4, 0, record({ key: "timed" }), { expiresAfterCycle: 5 });
    store.addToCell("life:9", shield(), { sourceLifeId: "life:2" });
    // Un trou dans les rangs : l'ordre de pose doit quand même survivre.
    store.removeAt(4, 0, "timed");
    store.addAt(1, 1, record({ key: "late" }));

    const wire = JSON.stringify(store.snapshot());
    const restored = new ModifierStore();
    restored.restore(JSON.parse(wire));

    expect(restored.snapshot()).toEqual(store.snapshot());
    expect(JSON.stringify(restored.snapshot())).toBe(wire);
    expect(keys(restored.getAt(1, 1))).toEqual(["bound", "late"]);
    expect(keys(restored.getForCell("life:9"))).toEqual(["shield"]);

    // Les index sont reconstruits : les durées de vie jouent encore.
    restored.removeSource("life:1");
    expect(keys(restored.getAt(1, 1))).toEqual(["late"]);
    restored.removeSource("life:2");
    expect(restored.getForCell("life:9")).toEqual([]);

    // Et la numérotation reprend après le dernier rang restauré.
    const before = Math.max(...store.snapshot().map(({ id }) => id));
    restored.addAt(0, 0, record());
    expect(restored.snapshot().at(-1)!.id).toBe(before + 1);
  });

  it("replaces its state on restore, and refuses a duplicated entry", () => {
    const source = new ModifierStore();
    source.addAt(1, 1, record());
    const store = new ModifierStore();
    store.addAt(3, 3, record({ key: "stale" }));

    store.restore(source.snapshot());
    expect(store.getAt(3, 3)).toEqual([]);
    expect(keys(store.getAt(1, 1))).toEqual(["aura"]);

    const [entry] = source.snapshot();
    expect(() => store.restore([entry!, entry!])).toThrow(RangeError);
  });

  it("replaces a modifier its source places again, with its new duration", () => {
    const store = new ModifierStore();
    store.addAt(1, 1, record(), { expiresAfterCycle: 3 });
    store.addAt(1, 1, record({ value: -5 }), { expiresAfterCycle: 9 });
    store.addToCell("life:7", shield());
    store.addToCell("life:7", shield());

    // Jamais cumulé avec lui-même : la dernière pose fait foi.
    expect(store.getAt(1, 1).map(({ value }) => value)).toEqual([-5]);
    expect(store.getForCell("life:7")).toHaveLength(1);
    expect(store.size).toBe(2);
    // L'ancienne échéance ne le fait plus tomber.
    expect(store.expireBeforeCycle(4)).toEqual([]);
    expect(store.expireBeforeCycle(10)).toHaveLength(1);
  });

  it("cumulates two sources, two names or two targets", () => {
    const store = new ModifierStore();
    store.addAt(1, 1, record());
    store.addAt(1, 1, record({ sourceLifeId: "life:2" }));
    store.addAt(1, 1, record({ key: "other" }));
    store.addAt(2, 1, record());

    expect(store.getAt(1, 1)).toHaveLength(3);
    expect(store.getAt(2, 1)).toHaveLength(1);
  });

  it("exposes its entries with their deadline, for whoever observes them", () => {
    const store = new ModifierStore();
    store.addAt(1, 1, record(), { expiresAfterCycle: 3 });
    store.addToCell("life:7", shield());

    expect(store.entriesAt(1, 1)).toMatchObject([
      { target: { kind: "tile", x: 1, y: 1 }, expiresAfterCycle: 3 },
    ]);
    expect(store.entriesForCell("life:7")).toMatchObject([
      { modifier: { key: "shield" }, expiresAfterCycle: null },
    ]);
    expect(store.entriesAt(0, 0)).toEqual([]);
  });
});
