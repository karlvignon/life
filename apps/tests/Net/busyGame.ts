import { CARD_DEFINITIONS } from "@/server/src/content/cards/Card.catalog";
import { SELECTABLE_ESSENCE_FAMILY_IDS } from "@/server/src/content/cards/CardCatalog";
import { playerIdOf } from "@/server/src/content/roster";
import type { GameCommand } from "@/game/code/Net/main";
import type { LocalSessionOptions } from "../LocalSession";

/** Commandes d'un scénario, rangées par le pas où elles s'appliquent. */
export type Script = Readonly<Record<number, ReadonlyArray<GameCommand>>>;

/** Toutes les cartes jouables : un scénario joue celles dont il a besoin. */
const EVERY_CARD = CARD_DEFINITIONS.filter(({ familyId }) =>
  SELECTABLE_ESSENCE_FAMILY_IDS.includes(familyId),
).map(({ id }) => id);

/**
 * Partie des scénarios : une petite carte où deux équipes de deux se
 * rencontrent vite, un cycle par pas pour traverser beaucoup de simulation
 * en peu de pas, et une main complète.
 */
export const BUSY_GAME: LocalSessionOptions = {
  config: { gridWidth: 20, gridHeight: 15, teamCount: 2, playersPerTeam: 2 },
  match: {
    simulation: { initialSpeed: 20, minSpeed: 0, maxSpeed: 20 },
    initialHand: EVERY_CARD,
  },
};

/** Un joueur de chaque équipe. */
const P1 = playerIdOf(1);
const P3 = playerIdOf(3);

function play(
  playerId: string,
  cardId: string,
  x: number,
  y: number,
  rotation: 0 | 90 | 180 | 270 = 0,
): GameCommand {
  return { kind: "play-card", playerId, cardId, origin: { x, y }, rotation };
}

/**
 * Une partie qui touche à tout : deux équipes voisines, plusieurs familles,
 * des pouvoirs, une carte créée, des réglages de vitesse et de météo, une
 * carte vidée puis rejouée.
 *
 * La Spawn ouvre aussitôt une portée de semis de 4 cases autour de sa
 * Fixture (posée en diagonale de l'origine) : tout le reste se sème dedans.
 */
export const BUSY_SCRIPT: Script = {
  1: [play(P1, "fixture:spawn", 6, 5), play(P3, "fixture:spawn", 11, 7)],
  2: [
    play(P1, "flora:flora-birth", 4, 2),
    play(P3, "mushroom:mushroom-birth", 12, 9),
    // Refusée : hors de la portée de semis de l'équipe.
    play(P1, "mushroom:cell", 18, 13),
  ],
  3: [
    play(P1, "flora:poison-flora", 10, 6),
    play(P3, "mushroom:heal-mushroom", 10, 8),
    play(P3, "flora:explosive-flora", 9, 7),
  ],
  4: [
    {
      kind: "create-card",
      playerId: P1,
      cells: [
        { x: 0, y: 0, familyId: "mushroom" },
        { x: 1, y: 0, familyId: "mushroom" },
        { x: 1, y: 1, familyId: "flora" },
      ],
    },
    { kind: "set-rules", rules: { staminaCostsDisabled: true } },
  ],
  6: [
    // La carte que le pas 4 a créée : la première de la partie.
    play(P1, "custom:1", 8, 8, 180),
    play(P3, "tree:tree-birth", 13, 4),
    play(P1, "mushroom:turning-mushroom", 5, 9, 90),
  ],
  9: [{ kind: "set-speed", stepsPerSecond: 10 }],
  12: [
    {
      kind: "weather-override",
      override: { enabled: true, windStrength: 6, degrees: -12 },
    },
    play(P3, "flora:toxic-bloom", 9, 4),
  ],
  20: [
    { kind: "weather-override", override: null },
    { kind: "set-speed", stepsPerSecond: 20 },
    play(P1, "mushroom:horizontal-line", 3, 7, 90),
  ],
  45: [{ kind: "clear-map" }],
  46: [play(P1, "flora:start", 8, 8)],
  // La cellule de départ n'ouvre sa portée de semis qu'une fois adulte.
  58: [
    play(P1, "flora:toxic-bloom", 8, 9),
    play(P1, "flora:flora-birth", 10, 6),
  ],
};

/** Dernier pas du scénario, plus de quoi laisser la simulation tourner. */
export const BUSY_SCRIPT_TICKS = 80;
