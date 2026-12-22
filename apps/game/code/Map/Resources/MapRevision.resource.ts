import type { CellRevision } from "../../Core/Contracts/Cell.contract";

export class MapRevision implements CellRevision {
  private value = 0;

  get current(): number {
    return this.value;
  }

  increment(): number {
    return ++this.value;
  }
}
