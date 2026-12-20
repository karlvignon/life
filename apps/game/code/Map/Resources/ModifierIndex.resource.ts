import {
  CellModifierStoreResource,
  type EnvironmentalModifierRecord,
} from "../../Core/Contracts/Cell.contract";

interface ModifierEntry<TModifier> {
  readonly modifier: TModifier;
  readonly expiresAfterCycle: number | null;
  readonly sourceLifeId?: string;
}

/**
 * Stockage Map générique ; la définition métier d'un modificateur reste hors du composant.
 * Adressé par coordonnées (ligne, puis colonne) : l'appelant n'a pas à
 * connaître les dimensions de la grille.
 */
export class ModifierIndex<TModifier = EnvironmentalModifierRecord> {
  private readonly rows = new Map<
    number,
    Map<number, Array<ModifierEntry<TModifier>>>
  >();

  getAt(x: number, y: number): ReadonlyArray<TModifier> {
    return (this.rows.get(y)?.get(x) ?? []).map(({ modifier }) => modifier);
  }

  addAt(
    x: number,
    y: number,
    modifier: TModifier,
    options: Readonly<{
      expiresAfterCycle?: number | null;
      sourceLifeId?: string;
    }> = {},
  ): void {
    let row = this.rows.get(y);
    if (!row) {
      row = new Map();
      this.rows.set(y, row);
    }
    const entries = row.get(x) ?? [];
    entries.push({
      modifier,
      expiresAfterCycle: options.expiresAfterCycle ?? null,
      sourceLifeId: options.sourceLifeId,
    });
    row.set(x, entries);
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

  removeAt(x: number, y: number, key: string, sourceLifeId?: string): void {
    const row = this.rows.get(y);
    const entries = row?.get(x);
    if (!row || !entries) return;
    const retained = entries.filter(
      ({ modifier, sourceLifeId: entrySource }) => {
        const record = modifier as EnvironmentalModifierRecord;
        return !(
          record.key === key &&
          (sourceLifeId === undefined || entrySource === sourceLifeId)
        );
      },
    );
    if (retained.length > 0) {
      row.set(x, retained);
      return;
    }
    row.delete(x);
    if (row.size === 0) this.rows.delete(y);
  }

  clear(): void {
    this.rows.clear();
  }

  private removeWhere(
    predicate: (entry: ModifierEntry<TModifier>) => boolean,
  ): void {
    for (const [y, row] of this.rows) {
      for (const [x, entries] of row) {
        const retained = entries.filter((entry) => !predicate(entry));
        if (retained.length === 0) row.delete(x);
        else row.set(x, retained);
      }
      if (row.size === 0) this.rows.delete(y);
    }
  }
}

export const ModifierIndexResource = CellModifierStoreResource;
