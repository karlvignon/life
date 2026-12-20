import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";

export const MUSHROOM_HORIZONTAL_LINE_CARD = Object.freeze({
  id: "mushroom:horizontal-line",
  familyId: "mushroom",
  pattern: cardPattern("x=3;y=1;cells=111"),
  label: "Horizontal line",
  rulesText:
    "Pose 3 Mushroom alignés. Ils suivent les règles de naissance en croix de leur essence.",
  behaviors: Object.freeze([{ type: "seed-range" as const, value: 3 }]),
}) satisfies CardDefinition;
