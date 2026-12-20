export interface CellStateProperties {
  readonly life: number;
  readonly maximumLife: number;
  readonly reproducibility: number;
}

export type CellStateDelta = Partial<CellStateProperties>;
