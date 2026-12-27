import { encodeBehaviorInstances } from "@/shared/content/behaviorInstances";
import type { BehaviorInstance } from "@/shared/content/behaviors";
import type { CustomCardDraft } from "@/shared/content/cards/CustomCard";
import { PICKUP_KINDS } from "@/shared/content/loots";
import { packIndex, type CellIndex } from "@/shared/content/map/grid";
import { lifeSequenceOf } from "@/shared/content/lives";
import {
  NEUTRAL_OWNER_RANK,
  NEUTRAL_PLAYER_ID,
  type PlayerId,
} from "@/shared/content/players";
import { waypointOf } from "../../engine/board/waypoints";
import { pointsOf } from "../../engine/objectives/objectives";
import type { MatchState, StepResult } from "../../engine/types";
import {
  CellSchema,
  CreatedCardCellSchema,
  CreatedCardSchema,
  ModifierSchema,
  NO_WAYPOINT,
  PickupSchema,
  PlayerSchema,
  SporeSchema,
  type MatchSchema,
} from "@/shared/schema/MatchSchema";

/** Ce qu'un pas a touché : `syncMatch` ne recopie que cela. */
export type MatchChanges = Pick<
  StepResult,
  "touchedCells" | "touchedModifiers" | "touchedSpores" | "touchedPickups"
>;

/**
 * Recopie la partie du moteur dans ce que Colyseus synchronise. C'est le
 * seul endroit qui écrit la partie dans le Schema (R2).
 *
 * Avec `changes` (le résultat du pas), seuls les cases, les spores, les
 * pickups et les modificateurs touchés sont relus : le coût suit ce qui a bougé, pas la taille de la
 * carte. Sans, tout est relu : au lancement, ou pour repartir d'un état sûr.
 */
export function syncMatch(
  state: MatchState,
  target: MatchSchema,
  changes: MatchChanges | null = null,
): void {
  target.tick = state.tick;
  target.winnerTeamId = state.objectives.winnerTeamId ?? "";
  target.clock.cycle = state.clock.cycle;
  target.clock.stepsPerSecond = state.clock.stepsPerSecond;
  target.cardRules.staminaCostsDisabled =
    state.cards.rules.staminaCostsDisabled;
  syncWeather(state, target);
  const ranks = syncPlayers(state, target);
  syncCreatedCards(state.cards.created, target);

  if (changes) {
    for (const index of changes.touchedCells) {
      syncCell(state, target, index, ranks);
    }
    for (const index of changes.touchedSpores) {
      syncSpore(state, target, index, ranks);
    }
    for (const index of changes.touchedPickups) {
      syncPickup(state, target, index);
    }
    for (const id of changes.touchedModifiers) syncModifier(state, target, id);
    return;
  }
  for (const key of [...target.cells.keys()]) {
    if (!state.board.cells.has(Number(key))) target.cells.delete(key);
  }
  for (const index of state.board.cells.keys()) {
    syncCell(state, target, index, ranks);
  }
  for (const key of [...target.spores.keys()]) {
    if (!state.board.spores.has(Number(key))) target.spores.delete(key);
  }
  for (const index of state.board.spores.keys()) {
    syncSpore(state, target, index, ranks);
  }
  for (const key of [...target.pickups.keys()]) {
    if (!state.loots.pickups.has(Number(key))) target.pickups.delete(key);
  }
  for (const index of state.loots.pickups.keys()) {
    syncPickup(state, target, index);
  }
  for (const key of [...target.modifiers.keys()]) {
    if (!state.attributes.modifiers.has(Number(key))) {
      target.modifiers.delete(key);
    }
  }
  for (const id of state.attributes.modifiers.keys()) {
    syncModifier(state, target, id);
  }
}

function syncWeather(state: MatchState, target: MatchSchema): void {
  const { snapshot, override } = state.weather;
  const view = target.weather;
  view.cycle = snapshot.cycle;
  view.season = snapshot.season;
  view.windStrength = snapshot.windStrength;
  view.degrees = snapshot.degrees;
  view.hasOverride = override !== null;
  view.overrideEnabled = override?.enabled ?? false;
  view.overrideWindStrength = override?.windStrength ?? 0;
  view.overrideDegrees = override?.degrees ?? 0;
}

/** Recopie les joueurs, et renvoie le rang de chacun. */
function syncPlayers(
  state: MatchState,
  target: MatchSchema,
): ReadonlyMap<PlayerId, number> {
  const ranks = new Map<PlayerId, number>();
  for (const [id, player] of state.players) {
    const rank = ranks.size;
    ranks.set(id, rank);
    let view = target.players.get(id);
    if (!view) {
      view = new PlayerSchema();
      view.rank = rank;
      view.label = player.label;
      view.teamId = player.teamId;
      target.players.set(id, view);
    }
    view.stamina = player.stamina;
    view.maximumStamina = player.maximumStamina;
    view.handCount = player.hand.length;
    view.points = pointsOf(state.objectives, id);
    if (!sameList(view.hand, player.hand)) {
      view.hand.splice(0, view.hand.length, ...player.hand);
    }
    if (!sameList(view.ownCards, player.ownCards)) {
      view.ownCards.splice(0, view.ownCards.length, ...player.ownCards);
    }
    const waypoint = waypointOf(state.board, id)?.index ?? NO_WAYPOINT;
    if (view.waypoint !== waypoint) view.waypoint = waypoint;
  }
  return ranks;
}

function sameList(
  view: { readonly length: number; at(index: number): string | undefined },
  list: ReadonlyArray<string>,
): boolean {
  if (view.length !== list.length) return false;
  for (let index = 0; index < list.length; index++) {
    if (view.at(index) !== list[index]) return false;
  }
  return true;
}

/** Une carte créée ne change plus : la liste ne fait que s'allonger. */
function syncCreatedCards(
  created: ReadonlyArray<CustomCardDraft>,
  target: MatchSchema,
): void {
  for (
    let index = target.createdCards.length;
    index < created.length;
    index++
  ) {
    const draft = created[index]!;
    const view = new CreatedCardSchema();
    view.id = draft.id;
    view.label = draft.label;
    for (const cell of draft.cells) {
      const cellView = new CreatedCardCellSchema();
      cellView.x = cell.x;
      cellView.y = cell.y;
      cellView.familyId = cell.familyId;
      cellView.essenceId = cell.essenceId ?? "";
      for (const powerId of cell.powerIds ?? [])
        cellView.powerIds.push(powerId);
      view.cells.push(cellView);
    }
    target.createdCards.push(view);
  }
}

/**
 * Chaîne des comportements d'une cellule. Une liste de comportements ne se
 * modifie jamais, elle se remplace : la même liste donne la même chaîne.
 */
const encodedBehaviors = new WeakMap<
  ReadonlyArray<Readonly<BehaviorInstance>>,
  string
>();

function behaviorsOf(
  behaviors: ReadonlyArray<Readonly<BehaviorInstance>>,
): string {
  let encoded = encodedBehaviors.get(behaviors);
  if (encoded === undefined) {
    encoded = encodeBehaviorInstances(behaviors);
    encodedBehaviors.set(behaviors, encoded);
  }
  return encoded;
}

function syncCell(
  state: MatchState,
  target: MatchSchema,
  index: CellIndex,
  ranks: ReadonlyMap<PlayerId, number>,
): void {
  const key = String(index);
  const cell = state.board.cells.get(index);
  if (!cell) {
    target.cells.delete(key);
    return;
  }
  const sequence = lifeSequenceOf(cell.lifeId);
  let view = target.cells.get(key);
  // Une autre vie sur la même case : une autre cellule pour les clients.
  if (!view || view.sequence !== sequence) {
    view = new CellSchema();
    view.sequence = sequence;
    view.essenceId = cell.essenceId;
    view.bornAtCycle = cell.bornAtCycle;
    target.cells.set(key, view);
  }
  const owner =
    cell.playerId === NEUTRAL_PLAYER_ID
      ? NEUTRAL_OWNER_RANK
      : ranks.get(cell.playerId);
  if (owner === undefined) {
    throw new Error(`cell ${cell.lifeId} belongs to an unknown player`);
  }
  view.life = cell.life;
  view.maximumLife = cell.maximumLife;
  view.reproductionPoints = cell.reproductionPoints;
  view.owner = owner;
  view.rotationDegrees = cell.rotationDegrees;
  view.behaviors = behaviorsOf(cell.behaviors);
}

/**
 * Un spore ne change pas après le dépôt : celui d'un autre joueur, tombé sur
 * la même case, est une nouvelle entrée pour les clients.
 */
function syncSpore(
  state: MatchState,
  target: MatchSchema,
  index: CellIndex,
  ranks: ReadonlyMap<PlayerId, number>,
): void {
  const key = String(index);
  const spore = state.board.spores.get(index);
  if (!spore) {
    target.spores.delete(key);
    return;
  }
  const owner =
    spore.playerId === NEUTRAL_PLAYER_ID
      ? NEUTRAL_OWNER_RANK
      : ranks.get(spore.playerId);
  if (owner === undefined) {
    throw new Error(`spore ${key} belongs to an unknown player`);
  }
  if (target.spores.get(key)?.owner === owner) return;
  const view = new SporeSchema();
  view.owner = owner;
  target.spores.set(key, view);
}

/** Un pickup ne change pas après la pose : d'un autre type, c'est un autre. */
function syncPickup(
  state: MatchState,
  target: MatchSchema,
  index: CellIndex,
): void {
  const key = String(index);
  const pickup = state.loots.pickups.get(index);
  if (!pickup) {
    target.pickups.delete(key);
    return;
  }
  const kind = PICKUP_KINDS.indexOf(pickup.kind);
  if (target.pickups.get(key)?.kind === kind) return;
  const view = new PickupSchema();
  view.kind = kind;
  target.pickups.set(key, view);
}

/** Un modificateur ne change pas après la pose : il est là, ou il n'y est plus. */
function syncModifier(
  state: MatchState,
  target: MatchSchema,
  id: number,
): void {
  const key = String(id);
  const entry = state.attributes.modifiers.get(id);
  if (!entry) {
    target.modifiers.delete(key);
    return;
  }
  if (target.modifiers.has(key)) return;
  const { modifier, target: aim } = entry;
  const view = new ModifierSchema();
  view.tile =
    aim.kind === "tile" ? packIndex(aim.x, aim.y, state.board.width) : -1;
  view.cell = aim.kind === "cell" ? lifeSequenceOf(aim.lifeId) : 0;
  view.key = modifier.key;
  view.attribute = modifier.attribute;
  view.operation = modifier.operation;
  view.value = modifier.value;
  view.source = lifeSequenceOf(modifier.sourceLifeId);
  view.sourceEssenceId = modifier.sourceEssenceId;
  view.sourceX = modifier.sourceX;
  view.sourceY = modifier.sourceY;
  view.expiresAfterCycle = entry.expiresAfterCycle ?? -1;
  view.boundTo =
    entry.boundToSourceLifeId === null
      ? 0
      : lifeSequenceOf(entry.boundToSourceLifeId);
  target.modifiers.set(key, view);
}
