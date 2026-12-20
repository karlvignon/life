import { describe, expect, it } from "vitest";
import { packIndex, type CellIndex } from "../../../../Map/Types/Grid.type";
import type { TileBehavior } from "../../Behaviors/TileBehavior.component";
import { RelativeBirthSequence } from "../../Behaviors/RelativeBirthSequence.component";
import {
  Essence,
  type EssenceEvolutionInput,
} from "../../Essences/Essence.component";
import { createRelativeSequenceBirthBehavior } from "./RelativeSequenceBirthBehavior.component";

const bounds = { width: 7, height: 7 };

describe("RelativeSequenceBirthBehavior", () => {
  it("proposes parent plus its current relative offset", () => {
    const parentIndex = packIndex(2, 2, bounds.width);
    const essence = createSequenceEssence();
    const result = essence.evolve(
      makeInput(parentIndex, new RelativeBirthSequence([{ x: 0, y: 1 }])),
    );

    expect(result.births).toEqual([
      {
        index: packIndex(2, 3, bounds.width),
        parentIndices: [parentIndex],
        rotation: 0,
      },
    ]);
  });

  it("rotates the relative offset with its parent", () => {
    const parentIndex = packIndex(3, 3, bounds.width);
    const essence = createSequenceEssence();
    const result = essence.evolve(
      makeInput(parentIndex, new RelativeBirthSequence([{ x: 0, y: 1 }]), 90),
    );

    expect(result.births).toEqual([
      {
        index: packIndex(2, 3, bounds.width),
        parentIndices: [parentIndex],
        rotation: 90,
      },
    ]);
  });

  it("does not propose an occupied or out-of-bounds target", () => {
    const parentIndex = packIndex(2, 2, bounds.width);
    const occupiedTarget = packIndex(2, 3, bounds.width);
    const essence = createSequenceEssence();
    const occupiedInput = makeInput(
      parentIndex,
      new RelativeBirthSequence([{ x: 0, y: 1 }]),
    );
    occupiedInput.globalLivingIndices.add(occupiedTarget);

    expect(essence.evolve(occupiedInput).births).toEqual([]);

    const edgeIndex = packIndex(2, 6, bounds.width);
    expect(
      essence.evolve(
        makeInput(edgeIndex, new RelativeBirthSequence([{ x: 0, y: 1 }])),
      ).births,
    ).toEqual([]);
  });

  it("ignores cells that do not carry the sequence behavior", () => {
    const parentIndex = packIndex(2, 2, bounds.width);
    const essence = createSequenceEssence();
    const input = makeInput(parentIndex, null);

    expect(essence.evolve(input).births).toEqual([]);
  });
});

function createSequenceEssence(): Essence {
  return new Essence({
    id: "sequence-test",
    name: "Sequence test",
    color: 0xffffff,
    evolutionBehaviors: [
      createRelativeSequenceBirthBehavior("sequence-test-birth"),
    ],
  });
}

type MutableBehaviorAwareInput = EssenceEvolutionInput & {
  readonly behaviorsByIndex: ReadonlyMap<
    CellIndex,
    ReadonlyArray<TileBehavior>
  >;
  globalLivingIndices: Set<CellIndex>;
};

function makeInput(
  parentIndex: CellIndex,
  sequence: RelativeBirthSequence | null,
  rotation: 0 | 90 | 180 | 270 = 0,
): MutableBehaviorAwareInput {
  const living = new Set([parentIndex]);

  return {
    bounds,
    aliveIndices: living,
    essenceIndices: living,
    currentCycle: 1,
    globalLivingIndices: new Set(living),
    rotationsByIndex: new Map([[parentIndex, rotation]]),
    behaviorsByIndex: new Map([[parentIndex, sequence ? [sequence] : []]]),
  };
}
