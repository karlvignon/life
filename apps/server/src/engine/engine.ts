import type { CellIndex } from "@/shared/content/map/grid";
import type { MatchLayout } from "@/shared/content/matchLayout";
import type { PlayerId } from "@/shared/content/players";
import { createAttributes } from "./attributes/modifiers";
import { createBoard } from "./board/board";
import { createCards } from "./cards/cards";
import { createdCardRefusal, registerCreatedCard } from "./cards/created";
import { createClock } from "./clock/clock";
import { clearMap } from "./commands/clearMap";
import { createCard } from "./commands/createCard";
import { discardCard } from "./commands/discardCard";
import { playCard } from "./commands/playCard";
import { giveCard } from "./commands/giveCard";
import { removeCard } from "./commands/removeCard";
import { setCardRules } from "./commands/setCardRules";
import { setSpeed } from "./commands/setSpeed";
import { setWaypoint } from "./commands/setWaypoint";
import { setWeatherOverride } from "./commands/setWeatherOverride";
import { matchContent } from "./content";
import { placeStartingFixtures } from "./fixtures/fixtures";
import { createLoots } from "./loots/loots";
import { addLoot, defaultLootCards } from "./loots/pools";
import { createObjectives, isOver } from "./objectives/objectives";
import { createPlants } from "./plants/plants";
import { createPlayer, type PlayerSeed } from "./player/player";
import { resolveMatchRules, type MatchConfig } from "./rules";
import { createSeason } from "./season/season";
import { captureSystem } from "./systems/capture.system";
import { clockSystem } from "./systems/clock.system";
import { evolutionSystem } from "./systems/evolution.system";
import { growthSystem } from "./systems/growth.system";
import { lifecycleSystem } from "./systems/lifecycle.system";
import { modifierExpirationSystem } from "./systems/modifierExpiration.system";
import { pickupSystem } from "./systems/pickup.system";
import { scoreSystem } from "./systems/score.system";
import { seasonSystem } from "./systems/season.system";
import { sporeSystem } from "./systems/spore.system";
import { staminaSystem } from "./systems/stamina.system";
import { victorySystem } from "./systems/victory.system";
import { weatherSystem } from "./systems/weather.system";
import { weatherEffectsSystem } from "./systems/weatherEffects.system";
import type {
  Command,
  CommandResult,
  EngineEvent,
  MatchState,
  Rejection,
  StepResult,
} from "./types";
import { createWeather } from "./weather/weather";

/** État d'une partie qui commence : aucun joueur, aucune cellule. */
export function createMatchState(config: MatchConfig = {}): MatchState {
  const rules = resolveMatchRules(config);
  const season = createSeason(rules.season);
  return {
    rules,
    tick: 0,
    clock: createClock(rules.speed),
    season,
    weather: createWeather(season.transition, rules.weather),
    players: new Map(),
    cards: createCards(config.cardRules),
    board: createBoard(rules.grid.width, rules.grid.height, rules.grid.kind),
    attributes: createAttributes(),
    plants: createPlants(),
    objectives: createObjectives(),
    loots: createLoots(),
    layout: null,
  };
}

/**
 * La partie : son état, et la seule façon de le faire avancer.
 *
 * Le moteur est déterministe : il n'avance que par `step`, et une commande ne
 * s'applique que pendant un pas. Deux moteurs lancés avec les mêmes réglages,
 * qui reçoivent les mêmes joueurs et les mêmes commandes aux mêmes pas,
 * passent par les mêmes états.
 */
export class GameEngine {
  readonly state: MatchState;

  constructor(config: MatchConfig = {}) {
    this.state = createMatchState(config);
    // Le contenu se résout ici : des réglages invalides échouent au
    // lancement, pas au premier pas.
    matchContent(this.state);
  }

  /**
   * Fait entrer un joueur ; sans effet s'il y est déjà. Sa main est celle
   * qu'on lui donne, sinon celle de la partie, sinon les cartes que leur
   * définition marque `inStartingHand`.
   *
   * Les cartes qu'il a créées avant la partie (`seed.cards`) passent les
   * mêmes contrôles qu'une carte créée en partie : celle qui est refusée
   * (les règles ont changé depuis, ou son identifiant est pris) n'entre ni
   * au catalogue ni dans sa main.
   *
   * Son LootPool est celui qu'on lui donne (`seed.loots`), sinon toutes les
   * cartes de loot du jeu.
   */
  addPlayer(playerId: PlayerId, seed: PlayerSeed): void {
    const { state } = this;
    if (state.players.has(playerId)) return;
    if (!state.rules.teams.some(({ id }) => id === seed.teamId)) {
      throw new RangeError(`Unknown team: ${seed.teamId}`);
    }
    const refused = new Set<string>();
    for (const draft of seed.cards ?? []) {
      if (createdCardRefusal(state, draft)) refused.add(draft.id);
      else registerCreatedCard(state, draft);
    }
    // Une carte du jeu sans motif pour la grille de la partie ne s'y joue
    // pas : elle n'entre pas en main, d'où que la main vienne.
    const { cards, unplayableCardIds } = matchContent(state);
    const hand = (
      seed.hand ??
      state.rules.initialHand ??
      cards.cards.filter((card) => card.inStartingHand).map(({ id }) => id)
    ).filter(
      (cardId) => !refused.has(cardId) && !unplayableCardIds.has(cardId),
    );
    state.players.set(playerId, createPlayer(playerId, seed, hand));
    for (const cardId of seed.loots ?? defaultLootCards(state)) {
      addLoot(state, playerId, cardId);
    }
  }

  /**
   * Pose les fixtures de départ (le spawn de chaque joueur et les
   * sacred-trees) et les premiers pickups. À appeler une fois les joueurs entrés, avant le premier
   * pas, avec la disposition que la room a fait choisir (`planMatchLayout`).
   */
  placeFixtures(layout: MatchLayout): void {
    placeStartingFixtures(this.state, layout);
  }

  /**
   * Avance d'un pas. Ordre :
   *
   * 1. l'horloge, qui ouvre au plus un cycle ;
   * 2. la saison et la météo ;
   * 3. l'entretien du cycle : stamina, modificateurs échus ;
   * 4. les commandes, dans leur ordre d'arrivée : chacune voit la précédente ;
   * 5. la simulation du cycle : pousse, génération suivante, météo ;
   * 6. les spores que font germer les cellules devenues adultes, à chaque
   *    pas ;
   * 7. les pickups ramassés, à chaque pas, et leur réapparition ;
   * 8. le cycle de vie et la règle de mort, à chaque pas ;
   * 9. les objectifs : captures du cycle, points, puis vainqueur.
   *
   * Les étapes 3 et 5 ne tournent que le pas où un cycle s'ouvre, les
   * captures et le vainqueur aussi.
   *
   * Une partie gagnée est figée : le temps n'y passe plus, et chaque
   * commande est refusée avec `MATCH_ENDED`.
   */
  step(dtMs: number, commands: ReadonlyArray<Command>): StepResult {
    const { state } = this;
    if (isOver(state.objectives)) {
      state.tick += 1;
      return {
        rejections: commands.map(({ playerId, commandId }) => ({
          playerId,
          commandId,
          code: "MATCH_ENDED",
        })),
        events: [],
        touchedCells: drain(state.board.touched),
        touchedModifiers: drain(state.attributes.touched),
        touchedSpores: drain(state.board.touchedSpores),
        touchedPickups: drain(state.loots.touchedPickups),
      };
    }

    clockSystem(state, dtMs);
    seasonSystem(state);
    weatherSystem(state);
    staminaSystem(state);
    modifierExpirationSystem(state);

    const rejections: Rejection[] = [];
    const events: EngineEvent[] = [];
    for (const cmd of commands) {
      const result = this.execute(cmd);
      if (result.ok) {
        if (result.events) events.push(...result.events);
      } else {
        rejections.push({
          playerId: cmd.playerId,
          commandId: cmd.commandId,
          code: result.code,
        });
      }
    }

    growthSystem(state);
    evolutionSystem(state);
    weatherEffectsSystem(state);
    sporeSystem(state);
    events.push(...pickupSystem(state));
    lifecycleSystem(state);
    captureSystem(state);
    scoreSystem(state);
    victorySystem(state);

    state.tick += 1;
    return {
      rejections,
      events,
      touchedCells: drain(state.board.touched),
      touchedModifiers: drain(state.attributes.touched),
      touchedSpores: drain(state.board.touchedSpores),
      touchedPickups: drain(state.loots.touchedPickups),
    };
  }

  private execute(cmd: Command): CommandResult {
    switch (cmd.type) {
      case "playCard":
        return playCard(this.state, cmd);
      case "createCard":
        return createCard(this.state, cmd);
      case "discardCard":
        return discardCard(this.state, cmd);
      case "setWaypoint":
        return setWaypoint(this.state, cmd);
      case "clearMap":
        return clearMap(this.state, cmd);
      case "setSpeed":
        return setSpeed(this.state, cmd);
      case "setCardRules":
        return setCardRules(this.state, cmd);
      case "giveCard":
        return giveCard(this.state, cmd);
      case "removeCard":
        return removeCard(this.state, cmd);
      case "setWeatherOverride":
        return setWeatherOverride(this.state, cmd);
    }
  }
}

/** Vide l'ensemble et renvoie ce qu'il contenait. */
function drain<TValue extends CellIndex | number>(
  values: Set<TValue>,
): ReadonlySet<TValue> {
  const drained = new Set(values);
  values.clear();
  return drained;
}
