import type { AccessType } from "./ComponentType";
import type { CommandBuffer } from "./CommandBuffer";
import type { World } from "./World";

export enum SystemPhase {
  Input = "Input",
  PreSimulation = "PreSimulation",
  Simulation = "Simulation",
  PostSimulation = "PostSimulation",
  RenderExtraction = "RenderExtraction",
  Render = "Render",
}

export const SYSTEM_PHASES: readonly SystemPhase[] = Object.freeze([
  SystemPhase.Input,
  SystemPhase.PreSimulation,
  SystemPhase.Simulation,
  SystemPhase.PostSimulation,
  SystemPhase.RenderExtraction,
  SystemPhase.Render,
]);

export interface SystemContext {
  readonly world: World;
  readonly commands: CommandBuffer;
}

export interface System {
  readonly name: string;
  readonly phase: SystemPhase;
  readonly priority?: number;
  readonly reads?: readonly AccessType[];
  readonly writes?: readonly AccessType[];
  readonly after?: readonly string[];
  readonly before?: readonly string[];
  /**
   * Point de synchronisation : applique les commandes différées par les
   * systèmes précédents de la phase avant d'exécuter celui-ci.
   */
  readonly flushCommandsBefore?: boolean;
  /**
   * Condition d'exécution, évaluée à chaque frame juste avant le système :
   * s'il ne tourne pas, il ne déclenche pas non plus son point de
   * synchronisation.
   */
  runIf?(world: World): boolean;
  execute(context: SystemContext): void;
}
