import {
  layoutBirthShape,
  type BirthShapeLayout,
} from "@/shared/content/birthShapes";
import type { CellOffset, GridKind } from "@/shared/content/map/grid";
import type { Card } from "@/shared/content/cards/Card";
import { CARD_DEFINITIONS } from "@/shared/content/cards/Card.catalog";
import type {
  CardId,
  EssenceFamilyId,
} from "@/shared/content/cards/CardCatalog.type";
import {
  cardLabelMessage,
  essenceNameMessage,
  familyLabelMessage,
} from "../../Core/I18n/content";
import { contentMessage, literal, type Message } from "../../Core/I18n/Message";
import { presentPowerMarks, type PowerMarkView } from "./presentPowerMarks";

/** Cartes que le jeu déclare : leurs textes sont du contenu, à traduire. */
const GAME_CARD_IDS: ReadonlySet<CardId> = new Set(
  CARD_DEFINITIONS.map(({ id }) => id),
);

export interface CardPatternViewData {
  /** Forme des cases du motif : celle de la carte où la carte se joue. */
  readonly gridKind: GridKind;
  readonly bounds: Readonly<{ width: number; height: number }>;
  /** Chaque case porte la couleur de sa propre essence. */
  readonly cells: ReadonlyArray<Readonly<CellOffset & { color: number }>>;
  readonly cellCount: number;
  readonly annotations: ReadonlyArray<
    Readonly<{
      x: number;
      y: number;
      label: Message;
      /** Pouvoirs de la case ; vide si le repère signale autre chose. */
      powers: ReadonlyArray<PowerMarkView>;
    }>
  >;
}

export interface CardStatsViewData {
  readonly life: number;
  readonly maximumLife: number;
  readonly reproducibility: number;
}

/** Donnees deja assemblees pour le rendu, sans interpretation des behaviors. */
export interface CardViewData {
  readonly id: CardId;
  readonly familyId: EssenceFamilyId;
  readonly familyLabel: Message;
  readonly label: Message;
  readonly staminaCost: number;
  /** Elle quitte la main une fois jouée. */
  readonly consumable: boolean;
  /** Elle s'est gagnée sur la carte : aucun deck n'en contient. */
  readonly loot: boolean;
  /** `null` : la carte n'a pas de texte de règle. */
  readonly rulesText: Message | null;
  /** `null` : la carte n'a pas de texte d'ambiance. */
  readonly flavorText: Message | null;
  /** Essence principale de la carte : couleur du cadre et statistiques. */
  readonly essence: Readonly<{
    id: string;
    name: Message;
    color: number;
  }>;
  /** Noms des essences assignées en plus de celle de la famille. */
  readonly assignedEssenceNames: ReadonlyArray<Message>;
  readonly pattern: CardPatternViewData;
  /**
   * Les pouvoirs que le motif signale, chacun une fois : la légende de ses
   * repères. Vide pour une carte dont le texte de règle dit déjà tout.
   */
  readonly powerLegend: ReadonlyArray<PowerMarkView>;
  readonly stats: CardStatsViewData;
  /**
   * Carte behavior : le pouvoir qu'elle donne à une cellule vivante, et les
   * familles qui l'acceptent. Elle ne pose rien : son motif et ses
   * statistiques ne disent rien. `null` pour une carte qui pose des cellules.
   */
  readonly graft: CardGraftViewData | null;
  /** Capacité de la carte ; 1 pour presque toutes. */
  readonly capacity: number;
  /**
   * Comment ses plantes naissent dans cette partie : les parents et la case à
   * naître, sur les cases de `pattern.gridKind`. `null` si elles ne suivent
   * pas la forme de leur famille.
   */
  readonly birthPattern: BirthShapeLayout | null;
}

export interface CardGraftViewData {
  readonly power: PowerMarkView;
  readonly familyLabels: ReadonlyArray<Message>;
  /** Distance de la case visée jusqu'où il est donné ; 0 : elle seule. */
  readonly range: number;
}

/**
 * Transforme une carte metier en snapshot de presentation immuable.
 * Les textes de regle restent declaratifs : le presenter ne lit aucun behavior.
 */
export function transformToCardViewData(card: Card): CardViewData {
  const bounds = card.pattern.getBounds();
  const cells = card.pattern
    .getCells()
    .map(({ x, y, essence }) => Object.freeze({ x, y, color: essence.color }));
  const essence = card.essence;
  const properties = essence.initialState;
  const annotations = card.patternAnnotations.map(
    ({ x, y, label, powerIds = [] }, index) =>
      Object.freeze({
        x,
        y,
        label: contentMessage(
          `cards.${card.modelId}.patternAnnotations.${index}`,
          label,
        ),
        powers: presentPowerMarks(powerIds),
      }),
  );
  const legendIds = new Set(
    card.patternAnnotations.flatMap(({ powerIds = [] }) => powerIds),
  );

  return Object.freeze({
    id: card.id,
    familyId: card.familyId,
    familyLabel: describeFamilyLabel(card.familyId),
    label: describeCardLabel(card.modelId, card.label),
    staminaCost: card.staminaCost,
    consumable: card.consumable,
    loot: card.loot,
    rulesText: cardText(card.modelId, "rulesText", card.rulesText),
    flavorText: cardText(card.modelId, "flavorText", card.flavorText),
    essence: Object.freeze({
      id: essence.id,
      name: describeEssenceName(essence),
      color: essence.color,
    }),
    assignedEssenceNames: Object.freeze(
      card.assignedEssences.map(describeEssenceName),
    ),
    pattern: Object.freeze({
      gridKind: card.gridKind,
      bounds: Object.freeze({ ...bounds }),
      cells: Object.freeze(cells),
      cellCount: cells.length,
      annotations: Object.freeze(annotations),
    }),
    powerLegend: Object.freeze(presentPowerMarks(legendIds)),
    stats: Object.freeze({
      life: properties.life,
      maximumLife: properties.maximumLife,
      reproducibility: properties.reproductionPoints,
    }),
    graft: presentGraft(card),
    capacity: card.capacity,
    birthPattern:
      card.birthShape && layoutBirthShape(card.birthShape, card.gridKind),
  });
}

/** Ce qu'une carte behavior donne ; `null` pour une autre carte. */
export function presentGraft({
  graft,
  graftRange,
}: Card): CardGraftViewData | null {
  if (!graft) return null;
  const [power] = presentPowerMarks([graft.power.id]);
  return Object.freeze({
    power: power!,
    familyLabels: Object.freeze(graft.power.familyIds.map(describeFamilyLabel)),
    range: graftRange,
  });
}

/**
 * Nom d'une carte. Celui d'une carte du jeu se traduit ; celui d'une carte
 * créée par un joueur est une donnée, affichée telle quelle.
 */
export function describeCardLabel(cardId: CardId, label: string): Message {
  return GAME_CARD_IDS.has(cardId)
    ? cardLabelMessage(cardId, label)
    : literal(label);
}

/**
 * Nom d'une famille. Sans traduction, il se lit dans son identifiant :
 * `high-life` donne « High Life ».
 */
export function describeFamilyLabel(familyId: EssenceFamilyId): Message {
  return familyLabelMessage(familyId, formatFamilyLabel(familyId));
}

export function describeEssenceName({
  id,
  name,
}: Readonly<{ id: string; name: string }>): Message {
  return essenceNameMessage(id, name);
}

/** Un texte écrit sur la carte ; `null` quand le contenu n'en donne pas. */
function cardText(
  cardId: CardId,
  field: "rulesText" | "flavorText",
  text: string,
): Message | null {
  const trimmed = text.trim();
  return trimmed === ""
    ? null
    : contentMessage(`cards.${cardId}.${field}`, trimmed);
}

function formatFamilyLabel(familyId: EssenceFamilyId): string {
  return familyId
    .split("-")
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1)}`)
    .join(" ");
}
