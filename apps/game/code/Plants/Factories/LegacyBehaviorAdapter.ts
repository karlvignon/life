import type { CellBehaviorDefinition } from "@/shared/contracts/Behavior";
import type { BehaviorInstance } from "../Components/BehaviorSetComponent";
import { BlindSeeding } from "../Components/Behaviors/BlindSeeding.component";
import { FormationHealBehavior } from "../Components/Behaviors/FormationHealBehavior.component";
import { LifecycleEffectsBehavior } from "../Components/Behaviors/LifecycleEffectsBehavior.component";
import { RelativeBirthSequence } from "../Components/Behaviors/RelativeBirthSequence.component";
import { SeedRange } from "../Components/Behaviors/SeedRange.component";
import type { TileBehavior } from "../Components/Behaviors/TileBehavior.component";

/** Adaptateur temporaire pour la projection de rendu Map historique. */
export function deserializeLegacyBehaviors(
  behaviors: ReadonlyArray<Readonly<BehaviorInstance>>,
  resolveDefinition: (
    behaviorId: string,
  ) => Readonly<CellBehaviorDefinition> | undefined,
): ReadonlyArray<TileBehavior> {
  const result: TileBehavior[] = [];
  for (const behavior of behaviors) {
    if (behavior.behaviorId === "seed-range") {
      result.push(
        new SeedRange(
          typeof behavior.state?.value === "number"
            ? behavior.state.value
            : undefined,
          behavior.inheritanceRemaining,
        ),
      );
      continue;
    }
    if (behavior.behaviorId === "blind-seeding") {
      result.push(new BlindSeeding());
      continue;
    }
    if (behavior.behaviorId === "relative-birth-sequence") {
      const offsets = behavior.state?.offsets;
      const cursor = behavior.state?.cursor;
      if (!Array.isArray(offsets) || typeof cursor !== "number") continue;
      result.push(
        new RelativeBirthSequence(
          offsets as ReadonlyArray<Readonly<{ x: number; y: number }>>,
          cursor,
          behavior.inheritanceRemaining,
        ),
      );
      continue;
    }
    const definition = resolveDefinition(behavior.behaviorId);
    if (definition?.type === "lifecycle-effects") {
      result.push(
        new LifecycleEffectsBehavior({
          ...definition,
          inheritableScore: behavior.inheritanceRemaining,
        }),
      );
      continue;
    }
    if (definition?.type === "formation-heal") {
      result.push(
        new FormationHealBehavior({
          ...definition,
          inheritableScore: behavior.inheritanceRemaining,
        }),
      );
    }
  }
  return result;
}
