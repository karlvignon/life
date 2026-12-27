import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { CUSTOM_CARD_GRID_SIZE } from "../../content/cards/CustomCard";
import { ClearMapDto } from "./clearMap.message";
import {
  CREATE_CARD_MAX_CELL_POWERS,
  CREATE_CARD_MAX_CELLS,
  CreateCardDto,
} from "./createCard.message";
import { GiveCardDto } from "./giveCard.message";
import { JoinMatchDto } from "./joinMatch.message";
import { PlayCardDto } from "./playCard.message";
import { RemoveCardDto } from "./removeCard.message";
import { SetCardRulesDto } from "./setCardRules.message";
import { SetSpeedDto } from "./setSpeed.message";
import { SetWaypointDto } from "./setWaypoint.message";
import { SetWeatherOverrideDto } from "./setWeatherOverride.message";
import { StartMatchDto } from "./startMatch.message";
import { TakeSeatDto } from "./takeSeat.message";

const commandId = "c1";
const cell = { x: 0, y: 1, familyId: "mushroom" };

/** Pour chaque message : une forme acceptée, et des formes à refuser. */
const CASES: ReadonlyArray<{
  name: string;
  dto: z.ZodType;
  valid: unknown;
  invalid: ReadonlyArray<[reason: string, value: unknown]>;
}> = [
  {
    name: "playCard",
    dto: PlayCardDto,
    valid: { commandId, cardId: "fixture:spawn", x: 3, y: -2 },
    invalid: [
      ["no command id", { cardId: "a", x: 0, y: 0 }],
      ["empty command id", { commandId: "", cardId: "a", x: 0, y: 0 }],
      ["fractional cell", { commandId, cardId: "a", x: 0.5, y: 0 }],
      ["unsafe cell", { commandId, cardId: "a", x: 2 ** 60, y: 0 }],
      ["card id too long", { commandId, cardId: "a".repeat(129), x: 0, y: 0 }],
      ["not an object", "play"],
    ],
  },
  {
    name: "createCard",
    dto: CreateCardDto,
    valid: {
      commandId,
      cells: [
        cell,
        { ...cell, x: 1, essenceId: "sprout", powerIds: ["poison"] },
      ],
    },
    invalid: [
      ["cells not a list", { commandId, cells: cell }],
      ["cell without family", { commandId, cells: [{ x: 0, y: 0 }] }],
      ["fractional cell", { commandId, cells: [{ ...cell, x: 0.5 }] }],
      [
        "too many cells",
        { commandId, cells: Array(CREATE_CARD_MAX_CELLS + 1).fill(cell) },
      ],
      [
        "too many powers",
        {
          commandId,
          cells: [
            {
              ...cell,
              powerIds: Array(CREATE_CARD_MAX_CELL_POWERS + 1).fill("p"),
            },
          ],
        },
      ],
      [
        "power not a string",
        { commandId, cells: [{ ...cell, powerIds: [1] }] },
      ],
    ],
  },
  {
    name: "setWaypoint",
    dto: SetWaypointDto,
    valid: { commandId, position: { x: 3, y: -2 } },
    invalid: [
      ["no command id", { position: { x: 0, y: 0 } }],
      ["no position", { commandId }],
      ["fractional cell", { commandId, position: { x: 0.5, y: 0 } }],
      ["unsafe cell", { commandId, position: { x: 0, y: 2 ** 60 } }],
      ["half a position", { commandId, position: { x: 1 } }],
      ["a cell index", { commandId, position: 12 }],
    ],
  },
  {
    name: "clearMap",
    dto: ClearMapDto,
    valid: { commandId },
    invalid: [["no command id", {}]],
  },
  {
    name: "giveCard",
    dto: GiveCardDto,
    valid: { commandId, cardId: "loot:poison", capacity: 1 },
    invalid: [
      ["no command id", { cardId: "loot:poison", capacity: 1 }],
      ["no card", { commandId, capacity: 1 }],
      ["card id too long", { commandId, cardId: "a".repeat(129), capacity: 1 }],
      ["no capacity", { commandId, cardId: "loot:poison" }],
      ["no capacity at all", { commandId, cardId: "a", capacity: 0 }],
      ["fractional capacity", { commandId, cardId: "a", capacity: 1.5 }],
    ],
  },
  {
    name: "removeCard",
    dto: RemoveCardDto,
    valid: { commandId, cardId: "loot:poison:2#7" },
    invalid: [
      ["no command id", { cardId: "a" }],
      ["no card", { commandId }],
      ["card not a string", { commandId, cardId: 3 }],
    ],
  },
  {
    name: "setSpeed",
    dto: SetSpeedDto,
    valid: { commandId, stepsPerSecond: 2.5 },
    invalid: [
      ["not a number", { commandId, stepsPerSecond: "2" }],
      ["not finite", { commandId, stepsPerSecond: Number.POSITIVE_INFINITY }],
      ["NaN", { commandId, stepsPerSecond: Number.NaN }],
      ["negative", { commandId, stepsPerSecond: -1 }],
    ],
  },
  {
    name: "setCardRules",
    dto: SetCardRulesDto,
    valid: { commandId, staminaCostsDisabled: true },
    invalid: [["not a boolean", { commandId, staminaCostsDisabled: "yes" }]],
  },
  {
    name: "setWeatherOverride",
    dto: SetWeatherOverrideDto,
    valid: {
      commandId,
      override: { enabled: true, windStrength: 12, degrees: -3 },
    },
    invalid: [
      ["override left out", { commandId }],
      ["incomplete override", { commandId, override: { enabled: true } }],
      [
        "not finite",
        {
          commandId,
          override: { enabled: true, windStrength: Number.NaN, degrees: 0 },
        },
      ],
    ],
  },
  {
    name: "takeSeat",
    dto: TakeSeatDto,
    valid: { seat: 2 },
    invalid: [
      ["a player id", { seat: "player-3" }],
      ["negative", { seat: -1 }],
      ["fractional", { seat: 1.5 }],
    ],
  },
  {
    name: "startMatch",
    dto: StartMatchDto,
    valid: {},
    invalid: [["not an object", null]],
  },
  {
    name: "joinMatch",
    dto: JoinMatchDto,
    valid: { config: { teamCount: 3 }, seat: 0 },
    invalid: [["seat not a rank", { seat: "player-1" }]],
  },
];

describe.each(CASES)("$name message", ({ dto, valid, invalid }) => {
  it("accepts its shape and drops what it does not declare", () => {
    const parsed = dto.safeParse({ ...(valid as object), forged: "x" });

    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual(valid);
  });

  it.each(invalid)("refuses %s", (_reason, value) => {
    expect(dto.safeParse(value).success).toBe(false);
  });
});

describe("message bounds", () => {
  it("lets a player remove the weather override", () => {
    const parsed = SetWeatherOverrideDto.safeParse({
      commandId,
      override: null,
    });

    expect(parsed.data).toEqual({ commandId, override: null });
  });

  it("leaves room for every cell of the creation grid", () => {
    expect(CREATE_CARD_MAX_CELLS).toBeGreaterThanOrEqual(
      CUSTOM_CARD_GRID_SIZE ** 2,
    );
  });

  it("joins without options", () => {
    expect(JoinMatchDto.safeParse({}).data).toEqual({});
  });
});
