import type { CardDefinition } from "../Card.type";

export const MUSHROOM_HORIZONTAL_LINE_CARD = Object.freeze({
  familyId: "mushroom",
  patternId: "horizontal-line",
  label: "Horizontal line",
  staminaCost: 30,
  rulesText:
    "Pose 3 Mushroom alignés. Ils suivent les règles de naissance en croix de leur essence.",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
