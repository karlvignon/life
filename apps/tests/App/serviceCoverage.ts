import {
  AttributeChangeLogResource,
  InnateModifierSourceResource,
  ModifierStoreResource,
} from "@/client/code/Attributes/main";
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
} from "@/client/code/Core/Contracts/Cell.contract";
import { SimulationStepResource } from "@/client/code/Core/Contracts/Simulation.contract";
import type { ServiceCoverage } from "@/client/code/Core/ECS/Testing/AccessRecorder";
import {
  BehaviorCatalogResource,
  BehaviorSetComponentType,
  EssenceCatalogResource,
  EssenceRefComponentType,
  LifecycleStateComponentType,
  PlantsBalanceResource,
} from "@/client/code/Plants/main";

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
 * Frontières de service du client : un système déclare la façade qu'il
 * utilise, pas ce que le service touche derrière elle. Tout autre accès se
 * déclare.
 */
export const SERVICE_COVERAGE: ReadonlyArray<ServiceCoverage> = [
  {
    // Lecture d'un attribut : `createCellAttributeReader` (Attributes).
    facade: ModifierStoreResource,
    covers: ATTRIBUTE_READS,
  },
  {
    // Valeurs et modificateurs reçus de l'autorité : la réplique les écrit
    // par le journal des attributs, qui signale ce que le rendu doit refaire.
    facade: AttributeChangeLogResource,
    covers: [ModifierStoreResource, CellGridResource, ...ATTRIBUTE_READS],
  },
  {
    // Apparition et disparition d'une cellule : `CellCommandGateway` (Map).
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
      CellGridResource,
      CellSpatialResource,
      CellChangeLogResource,
      CellRevisionResource,
      SimulationStepResource,
      // Les modificateurs d'une cellule partent dans la même trame qu'elle.
      ModifierStoreResource,
    ],
  },
];
