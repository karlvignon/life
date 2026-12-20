import {
  isInBounds,
  packIndex,
  unpackIndex,
  type CellOffset,
} from "@/shared/contracts/Grid";
import type { TileBehavior } from "../../Behaviors/TileBehavior.component";
import {
  RELATIVE_BIRTH_SEQUENCE_BEHAVIOR_ID,
  RelativeBirthSequence,
} from "../../Behaviors/RelativeBirthSequence.component";
import type {
  EssenceEvolutionInput,
  EvolutionBehavior,
  EvolutionProposal,
} from "../../Essences/Essence.component";
import type { CellRotation as PlaceableRotation } from "@/shared/contracts/Grid";

/** Fait naître une cellule à l'offset courant de chacun des parents porteurs. */
export function createRelativeSequenceBirthBehavior(
  id: string,
): EvolutionBehavior {
  return Object.freeze({
    id,
    evaluate(input: EssenceEvolutionInput): EvolutionProposal {
      const { behaviorsByIndex } = input;
      if (!behaviorsByIndex) {
        return { births: [] };
      }

      const births = [];
      const parentIndices = [...input.essenceIndices].sort(
        (left, right) => left - right,
      );

      for (const parentIndex of parentIndices) {
        const sequence = findRelativeBirthSequence(
          behaviorsByIndex.get(parentIndex) ?? [],
        );
        if (!sequence) {
          continue;
        }

        const parent = unpackIndex(parentIndex, input.bounds.width);
        const rotation = input.rotationsByIndex?.get(parentIndex) ?? 0;
        const offset = rotateRelativeOffset(
          sequence.getCurrentOffset(),
          rotation,
        );
        const birthX = parent.x + offset.x;
        const birthY = parent.y + offset.y;
        if (!isInBounds(birthX, birthY, input.bounds)) {
          continue;
        }

        const birthIndex = packIndex(birthX, birthY, input.bounds.width);
        if (input.globalLivingIndices.has(birthIndex)) {
          continue;
        }

        births.push({
          index: birthIndex,
          parentIndices: [parentIndex],
          rotation,
        });
      }

      return { births };
    },
  });
}

export function rotateRelativeOffset(
  offset: Readonly<CellOffset>,
  rotation: PlaceableRotation,
): CellOffset {
  switch (rotation) {
    case 90:
      return { x: -offset.y, y: offset.x };
    case 180:
      return { x: -offset.x, y: -offset.y };
    case 270:
      return { x: offset.y, y: -offset.x };
    default:
      return { x: offset.x, y: offset.y };
  }
}

function findRelativeBirthSequence(
  behaviors: ReadonlyArray<TileBehavior>,
): RelativeBirthSequence | null {
  const behavior = behaviors.find(
    ({ id }) => id === RELATIVE_BIRTH_SEQUENCE_BEHAVIOR_ID,
  );
  return behavior instanceof RelativeBirthSequence ? behavior : null;
}
