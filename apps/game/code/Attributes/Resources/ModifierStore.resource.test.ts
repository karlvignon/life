import { describe, expect, it } from "vitest";
import type {
  ActiveModifierEntry,
  ActiveModifierRecord,
} from "@/server/src/content/activeModifiers";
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

/** Une entrée telle que le serveur l'envoie : sur une case. */
const onTile = (
  id: number,
  x: number,
  y: number,
  modifier = record(),
  expiresAfterCycle: number | null = null,
): ActiveModifierEntry => ({
  id,
  target: { kind: "tile", x, y },
  modifier,
  expiresAfterCycle,
  boundToSourceLifeId: null,
});

/** Une entrée telle que le serveur l'envoie : sur une cellule. */
const onCell = (
  id: number,
  lifeId: string,
  modifier = shield(),
): ActiveModifierEntry => ({
  id,
  target: { kind: "cell", lifeId },
  modifier,
  expiresAfterCycle: null,
  boundToSourceLifeId: null,
});

const keys = (records: ReadonlyArray<ActiveModifierRecord>) =>
  records.map(({ key }) => key);

describe("ModifierStore", () => {
  it("keeps tile and cell modifiers apart, in the order they were received", () => {
    const store = new ModifierStore();
    store.insertReplicated(onTile(1, 2, 3, record({ key: "first" })));
    store.insertReplicated(onTile(2, 2, 3, record({ key: "second" })));
    store.insertReplicated(onTile(3, 3, 2, record({ key: "elsewhere" })));
    store.insertReplicated(onCell(4, "life:7"));

    expect(keys(store.getAt(2, 3))).toEqual(["first", "second"]);
    expect(keys(store.getAt(3, 2))).toEqual(["elsewhere"]);
    expect(store.getAt(0, 0)).toEqual([]);
    expect(keys(store.getForCell("life:7"))).toEqual(["shield"]);
    expect(store.getForCell("life:8")).toEqual([]);
    expect(store.size).toBe(4);
  });

  it("replays no stacking rule: what the server sent is what it holds", () => {
    const store = new ModifierStore();
    // Même nom, même source, même case : le serveur aurait retiré le premier.
    store.insertReplicated(onTile(1, 1, 1));
    store.insertReplicated(onTile(2, 1, 1));

    expect(store.getAt(1, 1)).toHaveLength(2);
  });

  it("replaces the entry of a rank it already holds", () => {
    const store = new ModifierStore();
    store.insertReplicated(onTile(1, 1, 1, record({ value: -2 })));
    store.insertReplicated(onTile(1, 4, 4, record({ value: -5 })));

    expect(store.getAt(1, 1)).toEqual([]);
    expect(store.getAt(4, 4).map(({ value }) => value)).toEqual([-5]);
    expect(store.size).toBe(1);
  });

  it("removes an entry by its rank, and returns it", () => {
    const store = new ModifierStore();
    store.insertReplicated(onTile(1, 1, 1));
    store.insertReplicated(onCell(2, "life:9"));

    expect(store.removeReplicated(2)).toMatchObject({ id: 2 });
    expect(store.getForCell("life:9")).toEqual([]);
    expect(keys(store.getAt(1, 1))).toEqual(["aura"]);
    expect(store.removeReplicated(2)).toBeUndefined();
    expect(store.size).toBe(1);
  });

  it("empties itself on clear", () => {
    const store = new ModifierStore();
    store.insertReplicated(onTile(1, 1, 1));
    store.insertReplicated(onCell(2, "life:9"));

    store.clear();

    expect(store.size).toBe(0);
    expect(store.getAt(1, 1)).toEqual([]);
    expect(store.snapshot()).toEqual([]);
  });

  it("replaces its state on restore, in the order of the ranks", () => {
    const store = new ModifierStore();
    store.insertReplicated(onTile(9, 3, 3, record({ key: "stale" })));

    store.restore([
      onTile(5, 1, 1, record({ key: "late" })),
      onTile(2, 1, 1, record({ key: "early" })),
      onCell(3, "life:9"),
    ]);

    expect(store.getAt(3, 3)).toEqual([]);
    expect(keys(store.getAt(1, 1))).toEqual(["early", "late"]);
    expect(store.snapshot().map(({ id }) => id)).toEqual([2, 3, 5]);
  });

  it("refuses a duplicated entry on restore", () => {
    const store = new ModifierStore();
    const entry = onTile(1, 1, 1);

    expect(() => store.restore([entry, entry])).toThrow(RangeError);
  });

  it("holds its own copy of what it received", () => {
    const store = new ModifierStore();
    const entry = onTile(1, 1, 1);
    store.insertReplicated(entry);

    const [held] = store.snapshot();
    expect(held).toEqual(entry);
    expect(held).not.toBe(entry);
    expect(Object.isFrozen(held)).toBe(true);
    expect(Object.isFrozen(held!.modifier)).toBe(true);
  });

  it("exposes its entries with their deadline, for whoever observes them", () => {
    const store = new ModifierStore();
    store.insertReplicated(onTile(1, 1, 1, record(), 3));
    store.insertReplicated(onCell(2, "life:7"));

    expect(store.entriesAt(1, 1)).toMatchObject([
      { target: { kind: "tile", x: 1, y: 1 }, expiresAfterCycle: 3 },
    ]);
    expect(store.entriesForCell("life:7")).toMatchObject([
      { modifier: { key: "shield" }, expiresAfterCycle: null },
    ]);
    expect(store.entriesAt(0, 0)).toEqual([]);
  });
});
