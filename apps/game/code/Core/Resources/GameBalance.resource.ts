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

export interface GameDataConfig {
  staminaRecoveryPerSecond?: number;
  /** Forme de naissance par famille ; les familles absentes gardent la leur. */
  birthShapes?: BirthShapeAssignments;
  /** Durée de pousse par famille ; les familles absentes gardent la leur. */
  growthCycles?: GrowthCyclesByFamily;
}

export const DEFAULT_STAMINA_RECOVERY_PER_SECOND = 10;

/** Données d'équilibrage partagées par les features du jeu. */
export class GameBalance {
  readonly staminaRecoveryPerSecond: number;
  private readonly birthShapes = new Map<BirthFamilyId, BirthShapeId>();
  private currentBirthShapeRevision = 0;
  private readonly growthCycles: ReadonlyMap<string, number>;

  constructor(config: GameDataConfig = {}) {
    const staminaRecoveryPerSecond =
      config.staminaRecoveryPerSecond ?? DEFAULT_STAMINA_RECOVERY_PER_SECOND;

    if (
      !Number.isFinite(staminaRecoveryPerSecond) ||
      staminaRecoveryPerSecond < 0
    ) {
      throw new RangeError(
        "staminaRecoveryPerSecond must be a finite positive or zero number",
      );
    }

    this.staminaRecoveryPerSecond = staminaRecoveryPerSecond;

    for (const familyId of Object.keys(config.birthShapes ?? {})) {
      if (!isBirthFamilyId(familyId)) {
        throw new RangeError(`Family ${familyId} has no birth shape`);
      }
    }
    for (const familyId of BIRTH_FAMILY_IDS) {
      const shapeId =
        config.birthShapes?.[familyId] ?? DEFAULT_FAMILY_BIRTH_SHAPE[familyId];
      assertBirthShapeId(shapeId);
      this.birthShapes.set(familyId, shapeId);
    }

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

  /** Change à chaque modification d'une forme de naissance. */
  get birthShapeRevision(): number {
    return this.currentBirthShapeRevision;
  }

  /** Forme de naissance de la famille, ou undefined si elle n'en suit aucune. */
  getBirthShape(familyId: string): BirthShapeId | undefined {
    return isBirthFamilyId(familyId)
      ? this.birthShapes.get(familyId)
      : undefined;
  }

  /** S'applique dès le cycle suivant à toutes les cellules de la famille. */
  setBirthShape(familyId: string, shapeId: string): void {
    if (!isBirthFamilyId(familyId)) {
      throw new RangeError(`Family ${familyId} has no birth shape`);
    }
    assertBirthShapeId(shapeId);
    if (this.birthShapes.get(familyId) === shapeId) return;
    this.birthShapes.set(familyId, shapeId);
    this.currentBirthShapeRevision++;
  }
}

function assertBirthShapeId(shapeId: string): asserts shapeId is BirthShapeId {
  if (!isBirthShapeId(shapeId)) {
    throw new RangeError(`Unknown birth shape: ${shapeId}`);
  }
}
