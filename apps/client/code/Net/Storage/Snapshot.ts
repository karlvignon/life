import { applyModifierChanges, restoreModifiers } from "../../Attributes/main";
import { applyCards, applyCreatedCards, CardFacts } from "../../Cards/main";
import type { World } from "../../Core/ECS/World";
import { applySimulationClock } from "../../Core/main";
import { applyPickupChanges, restorePickups } from "../../Loots/main";
import {
  applyCellChanges,
  applySporeChanges,
  applyWaypoints,
  MapFacts,
  restoreCells,
  restoreSpores,
} from "../../Map/main";
import { applyObjectives } from "../../Objectives/main";
import { applyPlayers } from "../../Player/main";
import { applyWeather } from "../../Weather/main";
import type {
  GameFact,
  ReplicationFrame,
  WorldDelta,
} from "../Types/Protocol.type";

/**
 * Application d'une trame. Net n'écrit l'état d'aucune feature : chaque
 * propriétaire expose ce qu'il sait refaire de l'état reçu, et ce fichier
 * les enchaîne dans l'ordre.
 */

/**
 * Applique une trame à une réplique, en entier. Les changements de structure
 * passent par un tampon propre à la trame, appliqué aussitôt : la trame
 * suivante peut modifier une cellule née dans celle-ci.
 */
export function applyFrame(world: World, frame: ReplicationFrame): void {
  const { state } = frame;
  applySimulationClock(world, state.clock);
  applyPlayers(world, state.players);
  applyObjectives(world, state.objectives);
  // Une carte créée entre au catalogue avant la main qui la cite.
  if (frame.world) applyCreatedCards(world, frame.world.createdCards);
  applyCards(world, state.cards);
  applyWeather(world, state.weather);
  applyWaypoints(world, state.waypoints);
  if (frame.world) applyWorld(world, frame.world);
  for (const fact of frame.facts ?? []) publishFact(world, fact);
}

function applyWorld(world: World, delta: WorldDelta): void {
  const commands = world.commands();
  try {
    if (delta.full) restoreCells(world, commands, delta.cells.upserts);
    else applyCellChanges(world, commands, delta.cells);
    commands.flush();
  } catch (error) {
    commands.discard();
    throw error;
  }
  if (delta.full) restoreSpores(world, delta.spores.upserts);
  else applySporeChanges(world, delta.spores);
  if (delta.full) restorePickups(world, delta.pickups.upserts);
  else applyPickupChanges(world, delta.pickups);
  // Après les cellules : le rendu est prévenu pour celles qui existent.
  if (delta.full) restoreModifiers(world, delta.modifiers.added);
  else applyModifierChanges(world, delta.modifiers);
}

/**
 * Republie chez une réplique un fait décidé par l'autorité, dans la file de
 * la feature qui en est propriétaire : ses lecteurs réagissent comme si elle
 * venait de le publier.
 */
function publishFact(world: World, fact: GameFact): void {
  switch (fact.type) {
    case "map:cleared":
      MapFacts.of(world).emit("map:cleared", undefined);
      return;
    case "card:played":
      CardFacts.of(world).emit(fact.type, fact.payload);
      return;
    case "card:play-rejected":
      CardFacts.of(world).emit(fact.type, fact.payload);
      return;
    case "card:created":
      CardFacts.of(world).emit(fact.type, fact.payload);
      return;
    case "card:create-rejected":
      CardFacts.of(world).emit(fact.type, fact.payload);
      return;
    case "card:saved":
      CardFacts.of(world).emit(fact.type, fact.payload);
      return;
    case "card:looted":
      CardFacts.of(world).emit(fact.type, fact.payload);
      return;
    case "card:discard-rejected":
      CardFacts.of(world).emit(fact.type, fact.payload);
      return;
  }
}
