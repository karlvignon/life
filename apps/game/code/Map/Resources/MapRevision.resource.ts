import { CellRevisionResource } from "../../Core/Contracts/Cell.contract";

export class MapRevision {
  private value = 0;

  get current(): number {
    return this.value;
  }

  increment(): number {
    return ++this.value;
  }
}

export const MapRevisionResource = CellRevisionResource;
