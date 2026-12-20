import { BehaviorInheritanceScore } from "@/shared/contracts/Behavior";
import { RelativeBirthSequence } from "../../Behaviors/RelativeBirthSequence.component";
import type { BirthSequence } from "../../Behaviors/RelativeBirthSequence.component";
import {
  createPatternBirthBehavior,
  type BirthPattern,
} from "../../Evolution/Behaviors/PatternBirthBehavior.component";
import { createRelativeSequenceBirthBehavior } from "../../Evolution/Behaviors/RelativeSequenceBirthBehavior.component";
import { Essence } from "../Essence.component";
import {
  DEFAULT_MUSHROOM_COLOR,
  MUSHROOM_BIRTH_PATTERN,
  MUSHROOM_COLD_WEATHER_BEHAVIOR,
} from "./MushroomEssence.component";

export const TURNING_MUSHROOM_BIRTH_SEQUENCE: BirthSequence = Object.freeze([
  Object.freeze({ x: 0, y: 1 }),
  Object.freeze({ x: 0, y: 1 }),
  Object.freeze({ x: 1, y: 0 }),
  Object.freeze({ x: 1, y: 0 }),
]);

const PARENT_MUSHROOM_EVOLUTION = createPatternBirthBehavior(
  "mushroom-cross-birth",
  MUSHROOM_BIRTH_PATTERN,
);
const TURNING_MUSHROOM_EVOLUTION = createRelativeSequenceBirthBehavior(
  "turning-mushroom-sequence-birth",
);

export function createTurningMushroomSequenceBehavior(): RelativeBirthSequence {
  return new RelativeBirthSequence(
    TURNING_MUSHROOM_BIRTH_SEQUENCE,
    0,
    BehaviorInheritanceScore.INFINITE,
  );
}

/** Variante Mushroom dont chaque nouvelle pointe suit une séquence relative. */
export class TurningMushroomEssence extends Essence {
  constructor(color: number = DEFAULT_MUSHROOM_COLOR) {
    super({
      id: "turning-mushroom",
      evolutionFamilyId: "mushroom",
      evolutionPriority: 1,
      name: "Turning mushroom",
      color,
      evolutionBehaviors: [
        PARENT_MUSHROOM_EVOLUTION,
        TURNING_MUSHROOM_EVOLUTION,
      ],
      weatherBehaviors: [MUSHROOM_COLD_WEATHER_BEHAVIOR],
    });
  }

  getBirthPattern(): BirthPattern {
    return MUSHROOM_BIRTH_PATTERN;
  }

  getBirthSequence(): BirthSequence {
    return TURNING_MUSHROOM_BIRTH_SEQUENCE;
  }
}
