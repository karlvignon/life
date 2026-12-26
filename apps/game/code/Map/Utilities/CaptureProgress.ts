import type {
  BehaviorDefinition,
  BehaviorInstance,
} from "@/server/src/content/behaviors";
import type { TileInfoCaptureView } from "../Types/TileInfo.type";

/**
 * Où en est la capture d'une cellule, lue dans les comportements qu'elle
 * porte ; `null` si aucun ne la rend capturable. Le serveur seul fait
 * avancer la progression (`apps/server/src/engine/systems/capture.system.ts`).
 */
export function captureProgressOf(
  behaviors: ReadonlyArray<Readonly<BehaviorInstance>>,
  definitionOf: (id: string) => Readonly<BehaviorDefinition> | undefined,
): TileInfoCaptureView | null {
  for (const { behaviorId, state } of behaviors) {
    const definition = definitionOf(behaviorId);
    if (definition?.kind !== "cell.capturable") continue;
    const progress = state?.kind === "capture-progress" ? state : null;
    return {
      cycles: progress?.cycles ?? 0,
      required: definition.condition.cycles,
      playerId: progress?.playerId ?? null,
    };
  }
  return null;
}
