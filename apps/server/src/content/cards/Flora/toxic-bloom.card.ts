import type { CardDefinition } from "../Card.type";
import { DUPLICATION_POWER, POISON_POWER } from "../CardPower";
import { seedRangeBehavior } from "../SeedRange";

/** Fleur de la rangée : Duplication et Poison. */
const ROW_POWERS = [DUPLICATION_POWER, POISON_POWER];
/** Fleur du dessous : Poison seul. */
const STEM_POWERS = [POISON_POWER];

function cell(x: number, y: number, powers: typeof ROW_POWERS) {
  return {
    cell: Object.freeze({
      x,
      y,
      behaviors: Object.freeze(powers.map(({ behavior }) => behavior)),
    }),
    // Le motif de la carte marque chaque case de la lettre de ses pouvoirs.
    annotation: Object.freeze({
      x,
      y,
      label: powers.map(({ glyph }) => glyph).join(""),
    }),
  };
}

/**
 * Motif, dans une grille 3×3 :
 *   000
 *   111   ← Duplication + Poison
 *   010   ← Poison
 */
const CELLS = [
  cell(0, 1, ROW_POWERS),
  cell(1, 1, ROW_POWERS),
  cell(2, 1, ROW_POWERS),
  cell(1, 2, STEM_POWERS),
];

export const TOXIC_BLOOM_CARD = Object.freeze({
  id: "flora:toxic-bloom",
  familyId: "flora",
  pattern: Object.freeze({
    width: 3,
    height: 3,
    cells: Object.freeze(CELLS.map(({ cell }) => cell)),
  }),
  label: "ToxicBloom",
  rulesText: `Les 3 fleurs de la rangée portent ${DUPLICATION_POWER.label} et ${POISON_POWER.label} (${DUPLICATION_POWER.glyph}${POISON_POWER.glyph}), celle du dessous ${POISON_POWER.label} (${POISON_POWER.glyph}).`,
  patternAnnotations: Object.freeze(CELLS.map(({ annotation }) => annotation)),
  behaviors: Object.freeze([seedRangeBehavior(3)]),
  inStartingHand: true,
}) satisfies CardDefinition;
