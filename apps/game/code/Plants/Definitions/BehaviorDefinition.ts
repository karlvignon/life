import type { EssenceId } from "@/shared/contracts/Essence";
import type { CellOffset } from "@/shared/contracts/Grid";

export const INFINITE_INHERITANCE = -1;
export const NO_INHERITANCE = 0;

export interface BehaviorDefinitionBase {
  readonly id: string;
  readonly inheritableScore: number;
}

export interface LifeLikeBehaviorDefinition extends BehaviorDefinitionBase {
  readonly kind: "evolution.life-like";
  readonly birthNeighborCounts: ReadonlyArray<number>;
  readonly survivalNeighborCounts: ReadonlyArray<number>;
}

export interface PatternBirthBehaviorDefinition extends BehaviorDefinitionBase {
  readonly kind: "evolution.pattern-birth";
  readonly offsets: ReadonlyArray<Readonly<CellOffset>>;
  readonly parentScope: "family" | "essence";
}

/**
 * Naissance selon la forme attribuée à la famille de la cellule pour la partie
 * en cours : la règle `evolution.pattern-birth` de cette forme est appliquée.
 */
export interface FamilyBirthBehaviorDefinition extends BehaviorDefinitionBase {
  readonly kind: "evolution.family-birth";
}

export interface RelativeSequenceEvolutionDefinition extends BehaviorDefinitionBase {
  readonly kind: "evolution.relative-sequence";
  readonly stateBehaviorId: string;
}

/**
 * Dégâts périodiques hors plage de température : `min-degree-damage` frappe
 * sous `thresholdDegrees`, `max-degree-damage` au-dessus (seuil exclu).
 */
export interface DegreeDamageBehaviorDefinition extends BehaviorDefinitionBase {
  readonly kind: "weather.min-degree-damage" | "weather.max-degree-damage";
  readonly thresholdDegrees: number;
  readonly every: number;
  readonly lifeLoss: number;
}

export interface PassiveBehaviorDefinition extends BehaviorDefinitionBase {
  readonly kind: "cell.passive";
}

export interface RelativeSequenceStateDefinition extends BehaviorDefinitionBase {
  readonly kind: "cell.relative-sequence";
  readonly offsets: ReadonlyArray<Readonly<CellOffset>>;
}

export type EffectTarget = Readonly<CellOffset>;

export type LifecycleEffectDefinition =
  | {
      readonly type: "spawn-essence";
      readonly target: EffectTarget;
      readonly essenceId: EssenceId;
      readonly collision?: "if-empty" | "replace";
      readonly inheritSourceBehaviors?: boolean;
    }
  | {
      readonly type: "damage" | "heal";
      readonly target: EffectTarget;
      readonly amount: number;
    }
  | {
      readonly type: "cell-state:add";
      readonly target: EffectTarget;
      readonly property: "life" | "maximumLife" | "reproductionPoints";
      readonly value: number;
    }
  | {
      readonly type: "modifier:add";
      readonly target: EffectTarget;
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
      readonly target: EffectTarget;
      readonly key: string;
      readonly source?: "self" | "any";
    };

export interface LifecycleEffectsDefinition extends BehaviorDefinitionBase {
  readonly kind: "lifecycle.effects";
  readonly onBirth?: ReadonlyArray<LifecycleEffectDefinition>;
  readonly onCycle?: {
    readonly every: number;
    readonly effects: ReadonlyArray<LifecycleEffectDefinition>;
  };
  readonly onDeath?: ReadonlyArray<LifecycleEffectDefinition>;
}

export interface FormationHealDefinition extends BehaviorDefinitionBase {
  readonly kind: "lifecycle.formation-heal";
  readonly every: number;
  readonly amount: number;
  readonly target: EffectTarget;
  readonly requiredNeighbors: ReadonlyArray<EffectTarget>;
  readonly requiredEssenceId?: EssenceId;
}

export type BehaviorDefinition =
  | LifeLikeBehaviorDefinition
  | PatternBirthBehaviorDefinition
  | FamilyBirthBehaviorDefinition
  | RelativeSequenceEvolutionDefinition
  | DegreeDamageBehaviorDefinition
  | PassiveBehaviorDefinition
  | RelativeSequenceStateDefinition
  | LifecycleEffectsDefinition
  | FormationHealDefinition;

export function freezeBehaviorDefinition<T extends BehaviorDefinition>(
  definition: T,
): Readonly<T> {
  validateBehaviorDefinition(definition);
  return deepFreeze(structuredClone(definition));
}

export function validateBehaviorDefinition(
  definition: BehaviorDefinition,
): void {
  if (!definition.id.trim()) {
    throw new RangeError("behavior id must not be empty");
  }
  if (
    !Number.isSafeInteger(definition.inheritableScore) ||
    definition.inheritableScore < INFINITE_INHERITANCE
  ) {
    throw new RangeError("invalid behavior inheritance score");
  }
  if (definition.kind === "evolution.life-like") {
    validateNeighborCounts(definition.birthNeighborCounts);
    validateNeighborCounts(definition.survivalNeighborCounts);
  }
  if (
    definition.kind === "evolution.pattern-birth" ||
    definition.kind === "cell.relative-sequence"
  ) {
    validateOffsets(definition.offsets);
  }
  if (
    definition.kind === "weather.min-degree-damage" ||
    definition.kind === "weather.max-degree-damage"
  ) {
    if (!Number.isFinite(definition.thresholdDegrees)) {
      throw new RangeError("weather threshold must be finite");
    }
    if (!Number.isSafeInteger(definition.every) || definition.every <= 0) {
      throw new RangeError("weather interval must be a positive safe integer");
    }
    if (!Number.isFinite(definition.lifeLoss) || definition.lifeLoss < 0) {
      throw new RangeError("weather life loss must be non-negative and finite");
    }
  }
  if (definition.kind === "lifecycle.effects") {
    if (definition.onCycle && definition.onCycle.every <= 0) {
      throw new RangeError("lifecycle interval must be positive");
    }
  }
  if (definition.kind === "lifecycle.formation-heal") {
    if (!Number.isSafeInteger(definition.every) || definition.every <= 0) {
      throw new RangeError("formation interval must be positive");
    }
    validateOffsets(definition.requiredNeighbors);
  }
}

function validateNeighborCounts(counts: ReadonlyArray<number>): void {
  const unique = new Set(counts);
  if (
    unique.size !== counts.length ||
    counts.some(
      (value) => !Number.isSafeInteger(value) || value < 0 || value > 8,
    )
  ) {
    throw new RangeError("neighbor counts must be unique integers from 0 to 8");
  }
}

function validateOffsets(offsets: ReadonlyArray<Readonly<CellOffset>>): void {
  if (offsets.length === 0) throw new RangeError("offsets must not be empty");
  const keys = new Set<string>();
  for (const { x, y } of offsets) {
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) {
      throw new RangeError("offsets must be safe integers");
    }
    const key = `${x},${y}`;
    if (keys.has(key)) throw new RangeError("offsets must be unique");
    keys.add(key);
  }
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const nested of Object.values(value)) deepFreeze(nested);
  }
  return value;
}
