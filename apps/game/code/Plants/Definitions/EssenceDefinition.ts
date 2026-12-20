import type { EssenceId } from "@/shared/contracts/Essence";

export interface InitialCellState {
  readonly life: number;
  readonly maximumLife: number;
  readonly reproductionPoints: number;
}

/** Données de configuration seulement : aucune méthode de simulation. */
export interface EssenceDefinition {
  readonly id: EssenceId;
  readonly familyId: string;
  readonly priority: number;
  readonly name: string;
  readonly color: number;
  readonly reproductionCost: number;
  /**
   * Essence qu'un joueur peut assigner aux cases d'une carte qu'il crée, en
   * plus de l'essence de la famille.
   */
  readonly assignable: boolean;
  readonly initialState: InitialCellState;
  readonly evolutionBehaviorIds: ReadonlyArray<string>;
  readonly weatherBehaviorIds: ReadonlyArray<string>;
  readonly lifecycleBehaviorIds: ReadonlyArray<string>;
}

export function defineEssence(
  input: Readonly<{
    id: EssenceId;
    familyId?: string;
    priority?: number;
    name: string;
    color: number;
    reproductionCost?: number;
    assignable?: boolean;
    initialState?: Partial<InitialCellState>;
    evolutionBehaviorIds?: ReadonlyArray<string>;
    weatherBehaviorIds?: ReadonlyArray<string>;
    lifecycleBehaviorIds?: ReadonlyArray<string>;
  }>,
): Readonly<EssenceDefinition> {
  const definition: EssenceDefinition = {
    id: input.id,
    familyId: input.familyId ?? input.id,
    priority: input.priority ?? 0,
    name: input.name,
    color: input.color,
    reproductionCost: input.reproductionCost ?? 1,
    assignable: input.assignable ?? false,
    initialState: {
      life: input.initialState?.life ?? 100,
      maximumLife: input.initialState?.maximumLife ?? 100,
      reproductionPoints: input.initialState?.reproductionPoints ?? 10,
    },
    evolutionBehaviorIds: [...(input.evolutionBehaviorIds ?? [])],
    weatherBehaviorIds: [...(input.weatherBehaviorIds ?? [])],
    lifecycleBehaviorIds: [...(input.lifecycleBehaviorIds ?? [])],
  };
  validateEssenceDefinition(definition);
  Object.freeze(definition.initialState);
  Object.freeze(definition.evolutionBehaviorIds);
  Object.freeze(definition.weatherBehaviorIds);
  Object.freeze(definition.lifecycleBehaviorIds);
  return Object.freeze(definition);
}

export function validateEssenceDefinition(definition: EssenceDefinition): void {
  for (const [label, value] of [
    ["id", definition.id],
    ["familyId", definition.familyId],
    ["name", definition.name],
  ] as const) {
    if (!value.trim()) throw new RangeError(`${label} must not be empty`);
  }
  if (!Number.isSafeInteger(definition.priority) || definition.priority < 0) {
    throw new RangeError("priority must be a non-negative safe integer");
  }
  if (!Number.isSafeInteger(definition.color) || definition.color < 0) {
    throw new RangeError("color must be a non-negative safe integer");
  }
  if (
    !Number.isFinite(definition.reproductionCost) ||
    definition.reproductionCost < 0
  ) {
    throw new RangeError("reproduction cost must be non-negative and finite");
  }
  const state = definition.initialState;
  if (
    !Number.isFinite(state.life) ||
    !Number.isFinite(state.maximumLife) ||
    !Number.isFinite(state.reproductionPoints) ||
    state.maximumLife < 0
  ) {
    throw new RangeError("initial cell state contains invalid values");
  }
  for (const ids of [
    definition.evolutionBehaviorIds,
    definition.weatherBehaviorIds,
    definition.lifecycleBehaviorIds,
  ]) {
    if (new Set(ids).size !== ids.length || ids.some((id) => !id.trim())) {
      throw new RangeError("behavior ids must be unique and non-empty");
    }
  }
}

export function createInitialCellState(
  definition: Readonly<EssenceDefinition>,
): InitialCellState {
  return { ...definition.initialState };
}
