import type { EssenceId } from "./Essence";

export enum BehaviorInheritanceScore {
  INFINITE = -1,
  NONE = 0,
}

export interface RelativeEffectTarget {
  readonly offsetX: number;
  readonly offsetY: number;
}

export type CellMapEffectDefinition =
  | {
      readonly type: "spawn-essence";
      readonly target: RelativeEffectTarget;
      readonly essenceId: EssenceId;
      readonly collision?: "if-empty" | "replace";
      readonly inheritSourceBehaviors?: boolean;
    }
  | {
      readonly type: "damage" | "heal";
      readonly target: RelativeEffectTarget;
      readonly amount: number;
    }
  | {
      readonly type: "tile-data:add";
      readonly target: RelativeEffectTarget;
      readonly property: "life" | "maximumLife" | "reproducibility";
      readonly value: number;
    }
  | {
      readonly type: "modifier:add";
      readonly target: RelativeEffectTarget;
      readonly key: string;
      readonly property: "degrees" | "windStrength";
      readonly mode: "absolute" | "proportional";
      readonly value: number;
      readonly lifetime?:
        | { readonly type: "while-source-alive" }
        | { readonly type: "cycles"; readonly duration: number }
        | { readonly type: "permanent" };
    }
  | {
      readonly type: "modifier:remove";
      readonly target: RelativeEffectTarget;
      readonly key: string;
      readonly source?: "self" | "any";
    };

export type CellBehaviorDefinition =
  | { readonly type: "seed-range"; readonly value: number }
  | { readonly type: "blind-seeding" }
  | {
      readonly type: "lifecycle-effects";
      readonly id: string;
      readonly inheritableScore: number;
      readonly onBirth?: ReadonlyArray<CellMapEffectDefinition>;
      readonly onCycle?: {
        readonly every?: number;
        readonly effects: ReadonlyArray<CellMapEffectDefinition>;
      };
      readonly onDeath?: ReadonlyArray<CellMapEffectDefinition>;
    }
  | {
      readonly type: "formation-heal";
      readonly id: string;
      readonly inheritableScore: number;
      readonly every: number;
      readonly amount: number;
      readonly target: RelativeEffectTarget;
      readonly requiredNeighbors: ReadonlyArray<RelativeEffectTarget>;
      readonly requiredEssenceId?: EssenceId;
    }
  | {
      readonly type: "relative-birth-sequence";
      readonly inheritableScore: number;
      readonly offsets: ReadonlyArray<RelativeEffectTarget>;
    };
