import type { EssenceId } from "../../../../shared/contracts/Essence";
import type {
  CellIndex,
  CellRotation as PlaceableRotation,
  GridBounds,
} from "@/shared/contracts/Grid";
import type { WeatherSnapshot } from "@/shared/contracts/Weather";
import type { Essence } from "../Components/Essences/Essence.component";
import type {
  ModifierDefinition,
  ModifierLifetime,
} from "@/shared/contracts/Weather";
import type { CellStateProperties as TileDataProperties } from "@/shared/contracts/CellState";
import type { TileBehavior } from "../Components/Behaviors/TileBehavior.component";

export type BirthCause = "player-placement" | "simulation" | "hook";
export type DeathCause = "damage" | "evolution" | "weather" | "replacement";
export type LifecyclePhase = "birth" | "cycle" | "death";

export type TileProvenance =
  | { readonly kind: "player-placement"; readonly playerId: string }
  | { readonly kind: "simulation-birth"; readonly playerId: string };

export interface HookTileSnapshot {
  readonly index: CellIndex;
  readonly x: number;
  readonly y: number;
  readonly lifeId: string;
  readonly essenceId: EssenceId;
  readonly data: Readonly<TileDataProperties>;
  readonly provenance: TileProvenance;
  readonly rotation: PlaceableRotation;
  readonly behaviorIds: ReadonlyArray<string>;
}

export interface MapQuery {
  readonly bounds: GridBounds;
  getTile(x: number, y: number): HookTileSnapshot | null;
  getLivingTiles(): ReadonlyArray<HookTileSnapshot>;
}

interface BaseHookContext {
  readonly cycle: number;
  readonly self: HookTileSnapshot;
  readonly map: MapQuery;
}

export interface BirthHookContext extends BaseHookContext {
  readonly cause: BirthCause;
}

export interface CycleHookContext extends BaseHookContext {
  readonly weather: Readonly<WeatherSnapshot>;
}

export interface DeathHookContext extends BaseHookContext {
  readonly cause: DeathCause;
}

export interface MapPosition {
  readonly x: number;
  readonly y: number;
}

export type MapEffect =
  | {
      readonly type: "spawn-essence";
      readonly target: MapPosition;
      readonly essenceId: EssenceId;
      readonly collision?: "if-empty" | "replace";
      readonly inheritSourceBehaviors?: boolean;
    }
  | {
      readonly type: "damage";
      readonly target: MapPosition;
      readonly amount: number;
    }
  | {
      readonly type: "heal";
      readonly target: MapPosition;
      readonly amount: number;
    }
  | {
      readonly type: "tile-data:add";
      readonly target: MapPosition;
      readonly property: keyof TileDataProperties;
      readonly value: number;
    }
  | {
      readonly type: "modifier:add";
      readonly target: MapPosition;
      readonly key: string;
      readonly modifier: ModifierDefinition;
      readonly lifetime?: ModifierLifetime;
    }
  | {
      readonly type: "modifier:remove";
      readonly target: MapPosition;
      readonly key: string;
      readonly source?: "self" | "any";
    };

export interface EffectSource {
  readonly lifeId: string;
  readonly behaviorId: string;
  readonly phase: LifecyclePhase;
  readonly x: number;
  readonly y: number;
  readonly essence: Essence;
  readonly playerId: string;
  /** Behaviors propres à la tuile, capturés avant une éventuelle mort. */
  readonly tileBehaviors: ReadonlyArray<TileBehavior>;
}

export interface SourcedMapEffect {
  readonly source: EffectSource;
  readonly effect: MapEffect;
}
