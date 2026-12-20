import type { EssenceId } from "@/shared/contracts/Essence";
import type { PlayerId } from "@/shared/contracts/Player";

export type CellEffectCommand =
  | {
      readonly kind: "spawn-cell";
      readonly x: number;
      readonly y: number;
      readonly essenceId: EssenceId;
      readonly playerId: PlayerId;
      readonly sourceLifeId: string;
      readonly collision: "if-empty" | "replace";
      readonly inheritSourceBehaviors: boolean;
    }
  | {
      readonly kind: "damage-cell";
      readonly x: number;
      readonly y: number;
      readonly amount: number;
    }
  | {
      readonly kind: "heal-cell";
      readonly x: number;
      readonly y: number;
      readonly amount: number;
    }
  | {
      readonly kind: "add-cell-state";
      readonly x: number;
      readonly y: number;
      readonly property: "life" | "maximumLife" | "reproductionPoints";
      readonly value: number;
    }
  | {
      readonly kind: "add-environment-modifier";
      readonly x: number;
      readonly y: number;
      readonly key: string;
      readonly property: "degrees" | "windStrength";
      readonly mode: "absolute" | "proportional";
      readonly value: number;
      readonly sourceLifeId: string;
      readonly expiresAfterCycle: number | null;
    }
  | {
      readonly kind: "remove-environment-modifier";
      readonly x: number;
      readonly y: number;
      readonly key: string;
      readonly sourceLifeId?: string;
    };
