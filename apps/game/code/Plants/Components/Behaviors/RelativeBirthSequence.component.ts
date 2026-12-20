import type { CellOffset } from "@/shared/contracts/Grid";
import {
  BehaviorInheritanceScore,
  TileBehavior,
  validateInheritanceScore,
} from "./TileBehavior.component";

export const RELATIVE_BIRTH_SEQUENCE_BEHAVIOR_ID = "relative-birth-sequence";

export type BirthSequence = ReadonlyArray<Readonly<CellOffset>>;

/**
 * Curseur immuable transmis le long d'une suite de naissances relatives.
 * Chaque enfant avance d'une étape, y compris pour un héritage infini.
 */
export class RelativeBirthSequence extends TileBehavior {
  readonly id = RELATIVE_BIRTH_SEQUENCE_BEHAVIOR_ID;
  readonly cursor: number;
  readonly inheritableScore: number;

  private readonly sequence: BirthSequence;

  constructor(
    sequence: BirthSequence,
    cursor = 0,
    inheritableScore: number = BehaviorInheritanceScore.INFINITE,
  ) {
    super();
    this.sequence = freezeBirthSequence(sequence);
    validateCursor(cursor, this.sequence.length);
    validateInheritanceScore(inheritableScore);

    this.cursor = cursor;
    this.inheritableScore = inheritableScore;
    Object.freeze(this);
  }

  getSequence(): BirthSequence {
    return this.sequence;
  }

  getCurrentOffset(): Readonly<CellOffset> {
    return this.sequence[this.cursor];
  }

  override inherit(): RelativeBirthSequence | null {
    validateInheritanceScore(this.inheritableScore);
    if (this.inheritableScore === BehaviorInheritanceScore.NONE) {
      return null;
    }

    const inheritedScore =
      this.inheritableScore === BehaviorInheritanceScore.INFINITE
        ? BehaviorInheritanceScore.INFINITE
        : this.inheritableScore - 1;

    return new RelativeBirthSequence(
      this.sequence,
      (this.cursor + 1) % this.sequence.length,
      inheritedScore,
    );
  }

  protected withInheritanceScore(score: number): TileBehavior {
    return new RelativeBirthSequence(this.sequence, this.cursor, score);
  }
}

export function freezeBirthSequence(sequence: BirthSequence): BirthSequence {
  if (sequence.length === 0) {
    throw new RangeError("relative birth sequence must not be empty");
  }

  return Object.freeze(
    sequence.map(({ x, y }) => {
      if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) {
        throw new RangeError(
          "relative birth sequence offsets must be safe integers",
        );
      }
      if (x === 0 && y === 0) {
        throw new RangeError(
          "relative birth sequence cannot target its parent cell",
        );
      }

      return Object.freeze({ x, y });
    }),
  );
}

function validateCursor(cursor: number, sequenceLength: number): void {
  if (!Number.isSafeInteger(cursor) || cursor < 0 || cursor >= sequenceLength) {
    throw new RangeError(
      "relative birth sequence cursor must reference an existing offset",
    );
  }
}
