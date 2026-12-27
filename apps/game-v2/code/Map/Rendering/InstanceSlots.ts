/** Ce qui a bougé quand un emplacement est rendu. */
export interface SlotMove {
  /** L'emplacement rendu : s'il reste des objets, le dernier y est venu. */
  readonly freed: number;
  /** L'emplacement d'où vient le dernier objet ; `null` si rien n'a bougé. */
  readonly movedFrom: number | null;
}

/**
 * Emplacements d'un maillage instancié, tenus serrés : les `count` premiers
 * sont pris, sans trou, pour que le maillage n'en dessine pas un de trop.
 * Chaque objet est désigné par une clé (l'index de sa case). Rendre un
 * emplacement y amène le dernier : à l'appelant d'y recopier son instance.
 */
export class InstanceSlots {
  private readonly slotByKey = new Map<number, number>();
  private readonly keyBySlot: number[] = [];

  get count(): number {
    return this.keyBySlot.length;
  }

  slotOf(key: number): number | undefined {
    return this.slotByKey.get(key);
  }

  /** La clé de l'objet qui tient cet emplacement. */
  keyAt(slot: number): number | undefined {
    return this.keyBySlot[slot];
  }

  /** L'emplacement de cet objet : le sien s'il en a un, sinon un nouveau. */
  acquire(key: number): number {
    const existing = this.slotByKey.get(key);
    if (existing !== undefined) return existing;
    const slot = this.keyBySlot.length;
    this.keyBySlot.push(key);
    this.slotByKey.set(key, slot);
    return slot;
  }

  /** Rend l'emplacement de cet objet ; `null` s'il n'en avait pas. */
  release(key: number): SlotMove | null {
    const freed = this.slotByKey.get(key);
    if (freed === undefined) return null;
    this.slotByKey.delete(key);
    const last = this.keyBySlot.length - 1;
    const lastKey = this.keyBySlot.pop()!;
    if (freed === last) return { freed, movedFrom: null };
    this.keyBySlot[freed] = lastKey;
    this.slotByKey.set(lastKey, freed);
    return { freed, movedFrom: last };
  }

  clear(): void {
    this.slotByKey.clear();
    this.keyBySlot.length = 0;
  }
}
