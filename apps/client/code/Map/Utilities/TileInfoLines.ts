import type { ModifiableAttributeId } from "@/shared/content/attributes";
import { message, type Message } from "../../Core/I18n/Message";
import type {
  TileInfoCellView,
  TileInfoModifierView,
} from "../Types/TileInfo.type";

/**
 * Qui tient la cellule et, si elle se capture, où en est sa capture, ou si
 * elle est la tête d'une course, où en est son attente : une ligne chacun.
 */
export function ownershipLines({
  playerId,
  capture,
  runner,
}: Pick<TileInfoCellView, "playerId" | "capture" | "runner">): Message[] {
  const lines: Message[] = [
    message("map:tileInfo.owner", {
      owner: playerId ?? message("map:tileInfo.neutral"),
    }),
  ];
  if (capture) {
    const { cycles, required } = capture;
    lines.push(
      capture.playerId === null
        ? message("map:tileInfo.capture", { cycles, required })
        : message("map:tileInfo.captureBy", {
            cycles,
            required,
            player: capture.playerId,
          }),
    );
  }
  if (runner) {
    lines.push(
      runner.waited >= runner.required
        ? message("map:tileInfo.runReady")
        : message("map:tileInfo.runWaiting", {
            waited: runner.waited,
            required: runner.required,
          }),
    );
  }
  return lines;
}

/** Unité d'un montant : elle donne la phrase qui l'écrit (`map:tileInfo.amount`). */
type AmountUnit = "plain" | "percent" | "degrees";

/**
 * Unité de chaque attribut qu'un modificateur peut viser ; son libellé est la
 * phrase `map:tileInfo.attribute.<attribut>`. Un attribut `ratio` se lit en
 * pourcentage : 0.5 s'affiche 50 %.
 */
const ATTRIBUTE_DISPLAY: Readonly<
  Record<
    ModifiableAttributeId,
    { readonly unit: AmountUnit; readonly ratio?: true }
  >
> = {
  degrees: { unit: "degrees" },
  windStrength: { unit: "plain" },
  maximumLife: { unit: "plain" },
  damageResistance: { unit: "percent", ratio: true },
  seedRange: { unit: "plain" },
  guard: { unit: "percent", ratio: true },
  silence: { unit: "plain" },
};

/**
 * Ce qu'on lit d'un modificateur, morceau par morceau : ce qu'il change, qui
 * l'a posé, puis son nom et le temps qu'il lui reste quand un effet l'a posé
 * pour une durée.
 */
export function modifierParts(modifier: TileInfoModifierView): Message[] {
  const { unit, ratio } = ATTRIBUTE_DISPLAY[modifier.attribute];
  const amount =
    modifier.operation === "percent"
      ? amountMessage(modifier.value * 100, "percent")
      : amountMessage(modifier.value * (ratio ? 100 : 1), unit);
  const parts: Message[] = [
    message("map:tileInfo.modifier.change", {
      attribute: message(`map:tileInfo.attribute.${modifier.attribute}`),
      amount,
      operation: message(`map:tileInfo.operation.${modifier.operation}`),
    }),
    message("map:tileInfo.modifier.source", {
      source: modifier.sourceName,
      x: modifier.sourceX,
      y: modifier.sourceY,
    }),
  ];
  if (modifier.name !== null) parts.push(modifier.name);
  if (modifier.remainingCycles !== null) {
    parts.push(
      message("map:tileInfo.modifier.remaining", {
        count: modifier.remainingCycles,
      }),
    );
  }
  return parts;
}

function amountMessage(value: number, unit: AmountUnit): Message {
  return message(`map:tileInfo.amount.${unit}`, {
    value: formatSignedValue(value),
  });
}

function formatSignedValue(value: number): string {
  const sign = value > 0 ? "+" : "";
  const formattedValue = Number.isInteger(value)
    ? value.toString()
    : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return `${sign}${formattedValue}`;
}
