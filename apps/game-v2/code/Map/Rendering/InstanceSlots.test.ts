import { describe, expect, it } from "vitest";
import { InstanceSlots } from "./InstanceSlots";

/** Des emplacements où ces clés sont entrées, dans cet ordre. */
function slotsWith(...keys: number[]): InstanceSlots {
  const slots = new InstanceSlots();
  for (const key of keys) slots.acquire(key);
  return slots;
}

/** Les clés, emplacement par emplacement. */
function keysOf(slots: InstanceSlots): Array<number | undefined> {
  return Array.from({ length: slots.count }, (_, slot) => slots.keyAt(slot));
}

describe("InstanceSlots", () => {
  it("starts empty", () => {
    const slots = new InstanceSlots();

    expect(slots.count).toBe(0);
    expect(slots.slotOf(7)).toBeUndefined();
    expect(slots.keyAt(0)).toBeUndefined();
  });

  it("hands out tight slots, in the order the objects come in", () => {
    const slots = new InstanceSlots();

    expect([slots.acquire(40), slots.acquire(7), slots.acquire(19)]).toEqual([
      0, 1, 2,
    ]);
    expect(slots.count).toBe(3);
    expect(keysOf(slots)).toEqual([40, 7, 19]);
  });

  it("gives an object the slot it already holds", () => {
    const slots = slotsWith(40, 7);

    expect(slots.acquire(40)).toBe(0);
    expect(slots.count).toBe(2);
  });

  it("brings the last object into the freed slot, and says where it came from", () => {
    const slots = slotsWith(40, 7, 19, 3);

    expect(slots.release(7)).toEqual({ freed: 1, movedFrom: 3 });

    expect(slots.count).toBe(3);
    expect(keysOf(slots)).toEqual([40, 3, 19]);
    expect(slots.slotOf(3)).toBe(1);
    expect(slots.slotOf(7)).toBeUndefined();
    // L'ancien dernier emplacement n'est plus à personne.
    expect(slots.keyAt(3)).toBeUndefined();
  });

  it("moves nothing when the last slot is the one freed", () => {
    const slots = slotsWith(40, 7, 19);

    expect(slots.release(19)).toEqual({ freed: 2, movedFrom: null });
    expect(keysOf(slots)).toEqual([40, 7]);

    slots.release(40);
    expect(slots.release(7)).toEqual({ freed: 0, movedFrom: null });
    expect(slots.count).toBe(0);
  });

  it("frees nothing for an object that holds no slot", () => {
    const slots = slotsWith(40, 7);

    expect(slots.release(99)).toBeNull();
    slots.release(7);
    expect(slots.release(7)).toBeNull();
    expect(keysOf(slots)).toEqual([40]);
  });

  it("forgets everything on clear", () => {
    const slots = slotsWith(40, 7);

    slots.clear();

    expect(slots.count).toBe(0);
    expect(slots.slotOf(40)).toBeUndefined();
    expect(slots.acquire(7)).toBe(0);
  });

  it("stays tight and consistent through a long run of entries and exits", () => {
    const slots = new InstanceSlots();
    const present = new Set<number>();
    // Le tampon d'instances de l'appelant : il n'y recopie que ce que
    // `release` lui dit de déplacer.
    const buffer: number[] = [];
    let fullest = 0;
    let moves = 0;
    // Suite pseudo-aléatoire figée : le test rejoue toujours la même.
    let seed = 12345;
    const next = (bound: number): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      // Les bits de poids fort : ceux de poids faible se répètent vite.
      return (seed >>> 8) % bound;
    };

    for (let step = 0; step < 500; step++) {
      const key = next(40);
      if (next(3) === 0) {
        const move = slots.release(key);
        expect(move === null).toBe(!present.has(key));
        present.delete(key);
        if (move && move.movedFrom !== null) {
          buffer[move.freed] = buffer[move.movedFrom]!;
          moves++;
        }
      } else {
        buffer[slots.acquire(key)] = key;
        present.add(key);
      }

      expect(slots.count).toBe(present.size);
      fullest = Math.max(fullest, slots.count);
      expect(slots.keyAt(slots.count)).toBeUndefined();
      for (let slot = 0; slot < slots.count; slot++) {
        const held = slots.keyAt(slot)!;
        expect(present.has(held)).toBe(true);
        expect(slots.slotOf(held)).toBe(slot);
        expect(buffer[slot]).toBe(held);
      }
    }
    // La suite a bien rempli puis vidé des emplacements, pas tourné à vide.
    expect(fullest).toBeGreaterThan(10);
    expect(moves).toBeGreaterThan(10);
  });
});
