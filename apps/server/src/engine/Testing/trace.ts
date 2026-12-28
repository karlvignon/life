import type { BirthShapeAssignments } from "@/shared/content/birthShapes";
import { GameEngine } from "../engine";
import type { PlayerSeed } from "../player/player";
import type { MatchConfig } from "../rules";
import type { Command, MatchState, StepResult } from "../types";

/**
 * Une partie enregistrée : ce qu'il faut pour la rejouer (réglages, joueurs,
 * commandes de chaque pas) et l'empreinte de ce que le moteur en a fait à
 * chaque pas. Voir `reference.test.ts`.
 */
export interface ReferenceTrace {
  readonly config: MatchConfig;
  readonly players: ReadonlyArray<{
    readonly id: string;
    readonly seed: PlayerSeed;
  }>;
  readonly tickMs: number;
  /** Commandes de chaque pas qui en a, par numéro de pas (le premier est 1). */
  readonly commands: Readonly<Record<number, ReadonlyArray<Command>>>;
  /** Empreinte de l'état et du résultat après chaque pas, dans l'ordre. */
  readonly digests: ReadonlyArray<string>;
}

/**
 * Tout ce qu'un pas laisse derrière lui, sous une forme qui se compare :
 * l'état de la partie (sauf ses règles, qui ne changent pas) et ce que le
 * pas a répondu. Cellules et modificateurs gardent leur ordre de parcours :
 * il décide de l'ordre des effets, il fait partie des règles. Les spores
 * sont notés avec leur case.
 */
export function traceOf(state: MatchState, result: StepResult): unknown {
  return {
    tick: state.tick,
    clock: state.clock,
    season: state.season,
    weather: state.weather,
    players: [...state.players.values()],
    // Sans les exemplaires donnés : ces parties n'ont pas de loot.
    cards: { rules: state.cards.rules, created: state.cards.created },
    lifeSequence: state.board.lifeSequence,
    // Sans l'apparition à jouer : ces parties n'ont pas de pouvoir qui la lit.
    cells: [...state.board.cells.values()].map((cell) => ({
      ...cell,
      appearing: undefined,
    })),
    modifiers: [...state.attributes.modifiers.values()],
    modifierSequence: state.attributes.sequence,
    rejections: result.rejections,
    events: result.events,
    spores: [...state.board.spores.entries()],
  };
}

/**
 * Empreinte d'une valeur : deux valeurs de même contenu ont la même. Ce
 * n'est pas un secret, seulement de quoi comparer sans tout garder (cyrb53).
 */
export function digest(value: unknown): string {
  const text = JSON.stringify(value);
  let high = 0xdeadbeef;
  let low = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    high = Math.imul(high ^ code, 2654435761);
    low = Math.imul(low ^ code, 1597334677);
  }
  high =
    Math.imul(high ^ (high >>> 16), 2246822507) ^
    Math.imul(low ^ (low >>> 13), 3266489909);
  low =
    Math.imul(low ^ (low >>> 16), 2246822507) ^
    Math.imul(high ^ (high >>> 13), 3266489909);
  return (
    (low >>> 0).toString(16).padStart(8, "0") +
    (high >>> 0).toString(16).padStart(8, "0")
  );
}

/** Les parties enregistrées, par nom de fichier dans `./reference`. */
export const REFERENCE_TRACES = ["busy", "random-1", "random-2", "random-3"];

export function referencePath(name: string): URL {
  return new URL(`./reference/${name}.json`, import.meta.url);
}

/**
 * Formes de naissance des parties enregistrées : les régler dans le contenu ne
 * change pas ce qu'elles rejouent.
 */
const RECORDED_BIRTH_SHAPES: BirthShapeAssignments = {
  mushroom: "cross",
  flora: "ring",
};

/** Recharge de stamina des parties enregistrées, quel que soit le défaut. */
const RECORDED_STAMINA_RECOVERY = 10;

/** Rejoue une partie enregistrée et rend l'empreinte de chaque pas. */
export function replay(trace: ReferenceTrace): string[] {
  const engine = new GameEngine({
    ...trace.config,
    gameData: {
      staminaRecoveryPerCycle: RECORDED_STAMINA_RECOVERY,
      ...trace.config.gameData,
      birthShapes: RECORDED_BIRTH_SHAPES,
    },
  });
  for (const { id, seed } of trace.players) engine.addPlayer(id, seed);
  return trace.digests.map((_, index) => {
    const result = engine.step(trace.tickMs, trace.commands[index + 1] ?? []);
    return digest(traceOf(engine.state, result));
  });
}
