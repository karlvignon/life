import type { PlayerId } from "./players";
import type { TeamId, TeamReference } from "./teams";

export interface TeamConfig {
  readonly id: TeamId;
  readonly label: string;
  readonly color: number;
}

export const BLUE_TEAM_ID: TeamId = "blue";
export const RED_TEAM_ID: TeamId = "red";
export const BLUE_TEAM_COLOR = 0x3b82f6;
export const RED_TEAM_COLOR = 0xef4444;

/** Équipes nommées, dans l'ordre où une partie les distribue. */
const TEAM_PALETTE: ReadonlyArray<TeamConfig> = Object.freeze([
  { id: BLUE_TEAM_ID, label: "Blue team", color: BLUE_TEAM_COLOR },
  { id: RED_TEAM_ID, label: "Red team", color: RED_TEAM_COLOR },
  { id: "green", label: "Green team", color: 0x22c55e },
  { id: "yellow", label: "Yellow team", color: 0xeab308 },
  { id: "purple", label: "Purple team", color: 0xa855f7 },
  { id: "orange", label: "Orange team", color: 0xf97316 },
  { id: "cyan", label: "Cyan team", color: 0x06b6d4 },
  { id: "pink", label: "Pink team", color: 0xec4899 },
]);

/** Écart de teinte entre deux équipes générées : l'angle d'or, en degrés. */
const GENERATED_HUE_STEP = 137.508;

/**
 * Les `count` premières équipes d'une partie. Au-delà de la palette, une
 * équipe reçoit un numéro et une teinte qui s'écarte de ses voisines.
 */
export function createTeams(count: number): ReadonlyArray<TeamConfig> {
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError("team count must be a positive integer");
  }
  return Object.freeze(
    Array.from({ length: count }, (_, index) => {
      if (index < TEAM_PALETTE.length) return TEAM_PALETTE[index];
      const number = index + 1;
      return Object.freeze({
        id: `team-${number}`,
        label: `Team ${number}`,
        color: hueToColor((index * GENERATED_HUE_STEP) % 360),
      });
    }),
  );
}

/** Couleur saturée de teinte `hue` (degrés), en entier 0xRRGGBB. */
function hueToColor(hue: number): number {
  const saturation = 0.7;
  const lightness = 0.55;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const channel = (offset: number): number => {
    const k = (offset + hue / 30) % 12;
    const value =
      lightness - (chroma * Math.max(-1, Math.min(k - 3, 9 - k, 1))) / 2;
    return Math.round(value * 255);
  };
  return (channel(0) << 16) | (channel(8) << 8) | channel(4);
}

export interface PlayerConfig {
  id?: PlayerId;
  label?: string;
  maximumStamina?: number;
  initialStamina?: number;
}

/** Un joueur de l'effectif : une place, dans une équipe. */
export interface RosterPlayerConfig extends PlayerConfig {
  readonly id: PlayerId;
  readonly teamId: TeamId;
}

/** Forme d'un effectif : combien d'équipes, de combien de joueurs. */
export interface RosterShape {
  readonly teamCount: number;
  readonly playersPerTeam: number;
}

export const DEFAULT_ROSTER_SHAPE: RosterShape = Object.freeze({
  teamCount: 2,
  playersPerTeam: 2,
});

export interface Roster {
  readonly teams: ReadonlyArray<TeamConfig>;
  /** Joueurs dans l'ordre des places, équipe par équipe. */
  readonly players: ReadonlyArray<RosterPlayerConfig>;
}

/** Identifiant du joueur de la place `number`, comptée à partir de 1. */
export function playerIdOf(number: number): PlayerId {
  return `player-${number}`;
}

/**
 * Effectif d'une partie : `teamCount` équipes de `playersPerTeam` joueurs.
 * Deux mondes qui reçoivent la même forme ont le même effectif, dans le même
 * ordre. `primary` surcharge le premier joueur.
 */
export function createRoster(
  shape: RosterShape = DEFAULT_ROSTER_SHAPE,
  primary: PlayerConfig = {},
): Roster {
  const { teamCount, playersPerTeam } = shape;
  if (!Number.isSafeInteger(playersPerTeam) || playersPerTeam < 1) {
    throw new RangeError("players per team must be a positive integer");
  }
  const teams = createTeams(teamCount);
  const players = teams.flatMap((team, teamIndex) =>
    Array.from({ length: playersPerTeam }, (_, seat) => {
      const number = teamIndex * playersPerTeam + seat + 1;
      const overrides = number === 1 ? primary : {};
      return {
        ...overrides,
        id: overrides.id ?? playerIdOf(number),
        label: overrides.label ?? `Player ${number}`,
        teamId: team.id,
      };
    }),
  );
  return Object.freeze({ teams, players: Object.freeze(players) });
}

export function createTeamCatalog(
  configs: ReadonlyArray<TeamConfig>,
): ReadonlyMap<TeamId, Readonly<TeamReference>> {
  const teams = new Map<TeamId, Readonly<TeamReference>>();
  for (const { id, label, color } of configs) {
    if (!id.trim()) throw new RangeError("team id must not be empty");
    if (!label.trim()) throw new RangeError("team label must not be empty");
    if (!Number.isSafeInteger(color) || color < 0) {
      throw new RangeError("team color must be a non-negative safe integer");
    }
    if (teams.has(id)) throw new RangeError(`Duplicate team id: ${id}`);
    teams.set(id, Object.freeze({ id, label, color }));
  }
  return teams;
}
