import type {
  CardCellDefinition,
  CardDefinition,
  CardId,
  CardPatternAnnotation,
  EssenceFamilyId,
} from "./Card.type";
import { validateCellBehaviorDefinition } from "../behaviors";
import type { EssenceId } from "../essences";
import {
  DEFAULT_CARD_SEED_RANGE_VALUE,
  ESSENCE_DEFINITIONS,
} from "./Card.catalog";
import { assignedEssenceIds, CARD_COST, computeCardCost } from "./CardCost";
import { seedRangeBehavior } from "./SeedRange";
import type { Card } from "./Card";
import { essenceCellBehaviors } from "./EssenceBehaviors";
import type { GridKind } from "../map/grid";
import { DEFAULT_GRID_KIND } from "../map/mapGrid";
import {
  CARD_POWERS,
  getCardPower,
  type CardPowerDefinition,
  type CardPowerId,
} from "./CardPower";

/** Cases de chaque côté de la case centrale de la grille de création. */
const CUSTOM_CARD_GRID_RADIUS = 2;

/**
 * Côté de la grille sur laquelle un joueur dessine sa carte. Déduit du rayon,
 * il est toujours impair : la grille a une case centrale.
 */
export const CUSTOM_CARD_GRID_SIZE = 2 * CUSTOM_CARD_GRID_RADIUS + 1;

/**
 * Cellule posée sur la grille de création. Chacune choisit sa famille, son
 * essence et ses pouvoirs : une même carte peut mêler plusieurs familles.
 */
export interface CustomCardCellDraft {
  readonly x: number;
  readonly y: number;
  readonly familyId: EssenceFamilyId;
  /** Essence assignée de sa famille ; l'essence type quand elle est absente. */
  readonly essenceId?: EssenceId;
  /** Pouvoirs portés par cette cellule (voir CardPower.ts). */
  readonly powerIds?: ReadonlyArray<CardPowerId>;
}

/**
 * Carte en cours de création par un joueur : une grille vide au départ. Un
 * dessin vaut pour un type de grille, celui de la partie où il est fait : ses
 * cases sont des décalages dans le repère de cette grille.
 */
export interface CustomCardDraft {
  readonly id: CardId;
  readonly label: string;
  /** Cellules posées, en coordonnées de la grille de création. */
  readonly cells: ReadonlyArray<CustomCardCellDraft>;
}

export type CustomCardIssue =
  | "no-cell"
  | "cell-outside-grid"
  | "duplicate-cell"
  | "family-not-allowed"
  | "power-not-allowed"
  | "over-budget";

/** Coût courant du brouillon : 0 tant qu'aucune cellule n'est posée. */
export function customCardCost(draft: CustomCardDraft): number {
  return computeCardCost({
    cellFamilyIds: draft.cells.map(({ familyId }) => familyId),
    assignedEssenceCount: assignedEssenceIds(draft.cells, FAMILY_ESSENCE_IDS)
      .length,
    powerCount: new Set(draft.cells.flatMap(({ powerIds }) => powerIds ?? []))
      .size,
  });
}

/** Raisons pour lesquelles le brouillon ne peut pas encore devenir une carte. */
export function customCardIssues(
  draft: CustomCardDraft,
): ReadonlyArray<CustomCardIssue> {
  const issues = new Set<CustomCardIssue>();
  if (draft.cells.length === 0) issues.add("no-cell");

  const visited = new Set<string>();
  for (const { x, y, familyId, powerIds = [] } of draft.cells) {
    if (!isInsideCustomCardGrid(x) || !isInsideCustomCardGrid(y))
      issues.add("cell-outside-grid");
    const key = `${x}:${y}`;
    if (visited.has(key)) issues.add("duplicate-cell");
    visited.add(key);

    if (!isCreatableFamily(familyId)) issues.add("family-not-allowed");
    if (
      powerIds.some(
        (powerId) => !getCardPower(powerId)?.familyIds.includes(familyId),
      )
    ) {
      issues.add("power-not-allowed");
    }
  }

  if (customCardCost(draft) > CARD_COST.maximum) issues.add("over-budget");
  return [...issues];
}

/**
 * Transforme un brouillon valide en définition de carte, pour le type de
 * grille sur lequel il a été dessiné : la carte n'a que ce motif, et ses
 * pouvoirs visent les cases de cette grille. Le motif est recadré sur ses
 * cellules : la carte se pose depuis la première, pas depuis le coin de la
 * grille de création. La carte prend la famille de sa première cellule.
 */
export function createCustomCard(
  draft: CustomCardDraft,
  gridKind: GridKind = DEFAULT_GRID_KIND,
): CardDefinition {
  const issues = customCardIssues(draft);
  if (issues.length > 0) {
    throw new RangeError(
      `Custom card ${draft.id} is not valid: ${issues.join(", ")}`,
    );
  }

  const minX = Math.min(...draft.cells.map(({ x }) => x));
  const minY = Math.min(...draft.cells.map(({ y }) => y));
  const drafts = [...draft.cells].sort((a, b) => a.y - b.y || a.x - b.x);
  const familyId = drafts[0]!.familyId;
  const powers = new Map<CardPowerId, CardPowerDefinition>();
  const annotations: CardPatternAnnotation[] = [];

  const cells = drafts.map((cell): CardCellDefinition => {
    // Une cellule d'une autre famille se reconnaît à l'essence de celle-ci.
    const essenceId =
      cell.essenceId ??
      (cell.familyId === familyId
        ? undefined
        : familyEssenceIdOf(cell.familyId));
    const cellPowers = [...new Set(cell.powerIds ?? [])].map((powerId) =>
      getCardPower(powerId, gridKind)!,
    );
    for (const power of cellPowers) {
      // Frontière de confiance : ce que la carte donne à ses cellules est
      // revalidé ici, quel que soit l'auteur du brouillon.
      validateCellBehaviorDefinition(power.behavior);
      powers.set(power.id, power);
    }

    if (cellPowers.length > 0) {
      // Le motif de la carte marque les cases qui portent un pouvoir.
      annotations.push(
        Object.freeze({
          x: cell.x - minX,
          y: cell.y - minY,
          label: cellPowers.map(({ glyph }) => glyph).join(""),
          powerIds: Object.freeze(cellPowers.map(({ id }) => id)),
        }),
      );
    }

    // Ce que l'essence donne à sa cellule, puis ses pouvoirs.
    const behaviors = [
      ...essenceCellBehaviors(essenceId, gridKind),
      ...cellPowers.map(({ behavior }) => behavior),
    ];
    return Object.freeze({
      x: cell.x - minX,
      y: cell.y - minY,
      ...(essenceId !== undefined && { essenceId }),
      ...(behaviors.length > 0 && { behaviors: Object.freeze(behaviors) }),
    });
  });

  return Object.freeze({
    id: draft.id,
    familyId,
    label: draft.label,
    ...(powers.size > 0 && {
      rulesText: customCardRulesText([...powers.values()]),
    }),
    patterns: Object.freeze({
      [gridKind]: Object.freeze({
        width: Math.max(...cells.map(({ x }) => x)) + 1,
        height: Math.max(...cells.map(({ y }) => y)) + 1,
        cells: Object.freeze(cells),
        ...(powers.size > 0 && { annotations: Object.freeze(annotations) }),
      }),
    }),
    behaviors: Object.freeze([
      seedRangeBehavior(DEFAULT_CARD_SEED_RANGE_VALUE),
    ]),
  });
}

/**
 * Le dessin qui refait cette carte dans le créateur : ses cellules, centrées
 * sur la grille, avec leur famille, leur essence et leurs pouvoirs. `null`
 * pour une carte que le créateur ne sait pas dessiner : motif plus grand que
 * sa grille, famille fermée à la création, ou carte behavior, qui ne pose
 * aucune cellule.
 */
export function cardDraftCells(
  card: Card,
): ReadonlyArray<CustomCardCellDraft> | null {
  if (card.graft) return null;
  const { width, height } = card.pattern.getBounds();
  if (width > CUSTOM_CARD_GRID_SIZE || height > CUSTOM_CARD_GRID_SIZE) {
    return null;
  }
  const offsetX = Math.floor((CUSTOM_CARD_GRID_SIZE - width) / 2);
  const offsetY = Math.floor((CUSTOM_CARD_GRID_SIZE - height) / 2);
  const cardBehaviorIds = card.behaviors.map(({ behaviorId }) => behaviorId);
  const cells = card.pattern.getCells().map(({ x, y, essence, behaviors }) => {
    const behaviorIds = new Set([
      ...cardBehaviorIds,
      ...behaviors.map(({ behaviorId }) => behaviorId),
    ]);
    const powerIds = CARD_POWERS.filter(
      ({ behavior, familyIds }) =>
        behaviorIds.has(behavior.id) && familyIds.includes(essence.familyId),
    ).map(({ id }) => id);
    return {
      x: x + offsetX,
      y: y + offsetY,
      familyId: essence.familyId,
      ...(essence.id !== familyEssenceIdOf(essence.familyId) && {
        essenceId: essence.id,
      }),
      ...(powerIds.length > 0 && { powerIds }),
    };
  });
  return cells.every(({ familyId }) => isCreatableFamily(familyId))
    ? cells
    : null;
}

/** Légende des repères de pouvoir posés sur le motif de la carte. */
function customCardRulesText(
  powers: ReadonlyArray<CardPowerDefinition>,
): string {
  const legend = powers.map(({ glyph, label }) => `${glyph} = ${label}`);
  return `Pouvoirs des cases marquées : ${legend.join(", ")}.`;
}

/** Essence type de chaque famille : elle ne coûte jamais rien à une carte. */
const FAMILY_ESSENCE_IDS: ReadonlyArray<EssenceId> = Object.freeze(
  ESSENCE_DEFINITIONS.map(({ defaultEssenceId }) => defaultEssenceId),
);

function familyEssenceIdOf(familyId: EssenceFamilyId): EssenceId | undefined {
  return ESSENCE_DEFINITIONS.find(({ id }) => id === familyId)
    ?.defaultEssenceId;
}

function isCreatableFamily(familyId: EssenceFamilyId): boolean {
  const family = ESSENCE_DEFINITIONS.find(({ id }) => id === familyId);
  return family !== undefined && family.creatable !== false;
}

/** La coordonnée tombe-t-elle dans la grille de création ? */
export function isInsideCustomCardGrid(coordinate: number): boolean {
  return (
    Number.isSafeInteger(coordinate) &&
    coordinate >= 0 &&
    coordinate < CUSTOM_CARD_GRID_SIZE
  );
}
