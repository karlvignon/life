import {
  AttributeChangeLogResource,
  InnateModifierSourceResource,
  ModifierStoreResource,
} from "../../Attributes/main";
import {
  CellChangeLogResource,
  CellCommandGatewayResource,
  CellGridResource,
  CellRevisionResource,
  CellSpatialResource,
  GridPositionComponentType,
  LifeIdentityComponentType,
  LivingCellTag,
  OwnershipComponentType,
  ReproductionComponentType,
  RotationComponentType,
  VitalityComponentType,
} from "../../Core/Contracts/Cell.contract";
import {
  PlayerIndexResource,
  StaminaComponentType,
} from "../../Core/Contracts/Player.contract";
import { SimulationStepResource } from "../../Core/Contracts/Simulation.contract";
import type { ServiceCoverage } from "../../Core/ECS/Testing/AccessRecorder";
import { LifeIdSequenceResource } from "../../Map/Resources/LifeIdSequence.resource";
import { StaminaLedgerResource } from "../../Player/main";
import {
  BehaviorCatalogResource,
  BehaviorSetComponentType,
  EssenceCatalogResource,
  EssenceRefComponentType,
  LifecycleStateComponentType,
  NewbornTag,
  PlantsBalanceResource,
} from "../../Plants/main";

/** Ce que lire un attribut de cellule atteint, source innée de Plants comprise. */
const ATTRIBUTE_READS = [
  InnateModifierSourceResource,
  VitalityComponentType,
  ReproductionComponentType,
  LifeIdentityComponentType,
  BehaviorSetComponentType,
  BehaviorCatalogResource,
  EssenceRefComponentType,
  EssenceCatalogResource,
  LifecycleStateComponentType,
  PlantsBalanceResource,
  SimulationStepResource,
] as const;

/**
 * Frontières de service du jeu : un système déclare la façade qu'il utilise,
 * pas ce que le service touche derrière elle. Tout autre accès se déclare.
 */
export const SERVICE_COVERAGE: ReadonlyArray<ServiceCoverage> = [
  {
    // Lecture d'un attribut : `createCellAttributeReader` (Attributes).
    facade: ModifierStoreResource,
    covers: ATTRIBUTE_READS,
  },
  {
    // Application d'un effet : `createEffectApplier` (Attributes), seul
    // chemin d'écriture des bases et des modificateurs.
    facade: AttributeChangeLogResource,
    covers: [ModifierStoreResource, CellGridResource, ...ATTRIBUTE_READS],
  },
  {
    // Naissance et mort d'une cellule : `CellCommandGateway` (Map).
    facade: CellCommandGatewayResource,
    covers: [
      LivingCellTag,
      GridPositionComponentType,
      OwnershipComponentType,
      RotationComponentType,
      VitalityComponentType,
      ReproductionComponentType,
      LifeIdentityComponentType,
      EssenceRefComponentType,
      BehaviorSetComponentType,
      LifecycleStateComponentType,
      NewbornTag,
      CellGridResource,
      CellSpatialResource,
      CellChangeLogResource,
      CellRevisionResource,
      SimulationStepResource,
      LifeIdSequenceResource,
      // Une cellule emporte ses modificateurs en mourant.
      ModifierStoreResource,
    ],
  },
  {
    // Dépense de stamina : `StaminaLedger` (Player), seul chemin de débit.
    facade: StaminaLedgerResource,
    covers: [StaminaComponentType, PlayerIndexResource],
  },
];
