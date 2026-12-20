import {
  CellModifierStoreResource,
  type EnvironmentalModifierRecord,
} from "../../Core/Contracts/Cell.contract";
import type { CellIndex } from "../Types/Grid.type";

/** Stockage Map générique ; la définition métier d'un modificateur reste hors du composant. */
export class ModifierIndex<TModifier = EnvironmentalModifierRecord> {
  private readonly byTarget = new Map<
    CellIndex,
    Array<{
      readonly modifier: TModifier;
      readonly expiresAfterCycle: number | null;
      readonly sourceLifeId?: string;
    }>
  >();

  get(index: CellIndex): ReadonlyArray<TModifier> {
    return (this.byTarget.get(index) ?? []).map(({ modifier }) => modifier);
  }

  add(
    index: CellIndex,
    modifier: TModifier,
    options: Readonly<{
      expiresAfterCycle?: number | null;
      sourceLifeId?: string;
    }> = {},
  ): void {
    const modifiers = this.byTarget.get(index) ?? [];
    modifiers.push({
      modifier,
      expiresAfterCycle: options.expiresAfterCycle ?? null,
      sourceLifeId: options.sourceLifeId,
    });
    this.byTarget.set(index, modifiers);
  }

  expireBeforeCycle(currentCycle: number): void {
    if (!Number.isSafeInteger(currentCycle) || currentCycle < 0) {
      throw new RangeError("currentCycle must be a non-negative safe integer");
    }
    this.removeWhere(
      ({ expiresAfterCycle }) =>
        expiresAfterCycle !== null && expiresAfterCycle < currentCycle,
    );
  }

  removeSource(sourceLifeId: string): void {
    this.removeWhere((entry) => entry.sourceLifeId === sourceLifeId);
  }

  remove(index: CellIndex, key: string, sourceLifeId?: string): void {
    const entries = this.byTarget.get(index);
    if (!entries) return;
    const retained = entries.filter(
      ({ modifier, sourceLifeId: entrySource }) => {
        const record = modifier as EnvironmentalModifierRecord;
        return !(
          record.key === key &&
          (sourceLifeId === undefined || entrySource === sourceLifeId)
        );
      },
    );
    if (retained.length === 0) this.byTarget.delete(index);
    else this.byTarget.set(index, retained);
  }

  delete(index: CellIndex): boolean {
    return this.byTarget.delete(index);
  }

  clear(): void {
    this.byTarget.clear();
  }

  private removeWhere(
    predicate: (entry: {
      readonly modifier: TModifier;
      readonly expiresAfterCycle: number | null;
      readonly sourceLifeId?: string;
    }) => boolean,
  ): void {
    for (const [index, entries] of this.byTarget) {
      const retained = entries.filter((entry) => !predicate(entry));
      if (retained.length === 0) this.byTarget.delete(index);
      else this.byTarget.set(index, retained);
    }
  }
}

export const ModifierIndexResource = CellModifierStoreResource;
