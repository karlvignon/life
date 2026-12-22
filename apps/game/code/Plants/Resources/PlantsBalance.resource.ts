import {
  BIRTH_FAMILY_IDS,
  DEFAULT_FAMILY_BIRTH_SHAPE,
  isBirthFamilyId,
  isBirthShapeId,
  type BirthFamilyId,
  type BirthShapeAssignments,
  type BirthShapeId,
} from "@/shared/contracts/BirthShape";
import {
  DEFAULT_FAMILY_GROWTH_CYCLES,
  type GrowthCyclesByFamily,
} from "@/shared/contracts/Growth";
import { defineResource } from "../../Core/ECS/ComponentType";

export interface PlantsBalanceConfig {
  /** Forme de naissance par famille ; les familles absentes gardent la leur. */
  birthShapes?: BirthShapeAssignments;
  /** Durée de pousse par famille ; les familles absentes gardent la leur. */
  growthCycles?: GrowthCyclesByFamily;
}

/**
 * Équilibrage des plantes, fixé au lancement et immuable ensuite : forme de
 * naissance et durée de pousse de chaque famille.
 */
export class PlantsBalance {
  private readonly birthShapes: ReadonlyMap<BirthFamilyId, BirthShapeId>;
  private readonly growthCycles: ReadonlyMap<string, number>;

  constructor(config: PlantsBalanceConfig = {}) {
    for (const familyId of Object.keys(config.birthShapes ?? {})) {
      if (!isBirthFamilyId(familyId)) {
        throw new RangeError(`Family ${familyId} has no birth shape`);
      }
    }
    const birthShapes = new Map<BirthFamilyId, BirthShapeId>();
    for (const familyId of BIRTH_FAMILY_IDS) {
      const shapeId =
        config.birthShapes?.[familyId] ?? DEFAULT_FAMILY_BIRTH_SHAPE[familyId];
      assertBirthShapeId(shapeId);
      birthShapes.set(familyId, shapeId);
    }
    this.birthShapes = birthShapes;

    const growthCycles = new Map<string, number>();
    for (const [familyId, cycles] of Object.entries({
      ...DEFAULT_FAMILY_GROWTH_CYCLES,
      ...config.growthCycles,
    })) {
      if (!Number.isSafeInteger(cycles) || cycles < 0) {
        throw new RangeError(
          `growthCycles of ${familyId} must be a non-negative integer`,
        );
      }
      growthCycles.set(familyId, cycles);
    }
    this.growthCycles = growthCycles;
  }

  /**
   * Cycles qu'une cellule de la famille met à atteindre sa taille adulte ;
   * 0 pour une famille adulte dès son apparition.
   */
  getGrowthCycles(familyId: string): number {
    return this.growthCycles.get(familyId) ?? 0;
  }

  /**
   * Forme de naissance de la famille, fixée au lancement, ou undefined si elle
   * n'en suit aucune.
   */
  getBirthShape(familyId: string): BirthShapeId | undefined {
    return isBirthFamilyId(familyId)
      ? this.birthShapes.get(familyId)
      : undefined;
  }
}

function assertBirthShapeId(shapeId: string): asserts shapeId is BirthShapeId {
  if (!isBirthShapeId(shapeId)) {
    throw new RangeError(`Unknown birth shape: ${shapeId}`);
  }
}

export const PlantsBalanceResource =
  defineResource<PlantsBalance>("plants.balance");
