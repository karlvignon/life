import { isCellAttributeId } from "./attributes";
import {
  validateBehaviorDisplay,
  type BehaviorDisplay,
} from "./behaviorDisplay";
import {
  validateEffectDefinitions,
  validateEffectTarget,
  type EffectDefinition,
} from "./effects";
import type { CellIndex, CellOffset, GridShape } from "./map/grid";
import type { PlayerId } from "./players";
import {
  validateModifierDefinition,
  type ModifierDefinition,
} from "./modifiers";

/**
 * Vocabulaire unique des comportements : les règles de jeu des plantes,
 * écrites en données. Le contenu (cartes, essences) les déclare dans cette
 * forme et la simulation les interprète telles quelles, sans traduction.
 *
 * Un comportement décide *quand* agir ; ce qu'il produit est toujours un
 * effet (`Effect.ts`) ou un modificateur (`Modifier.ts`).
 *
 * Familles, par préfixe de `kind` :
 *
 * - `evolution.*` : qui naît, survit ou meurt à chaque cycle ; porté par une
 *   essence ;
 * - `weather.*` : réaction à la météo ; porté par une essence ;
 * - `lifecycle.*` : effets à la naissance, à chaque cycle, à la mort ;
 * - `cell.*` : ce que la cellule porte en propre (modificateurs innés, suite
 *   de naissances, course vers un waypoint, marqueur, capture, points).
 *
 * Ajouter un comportement : sa forme ici, sa ligne dans
 * `validateBehaviorDefinition` (le compilateur la réclame), puis son
 * interprétation dans Plants.
 */

export const INFINITE_INHERITANCE = -1;
export const NO_INHERITANCE = 0;

export enum BehaviorInheritanceScore {
  INFINITE = INFINITE_INHERITANCE,
  NONE = NO_INHERITANCE,
}

/** Ce que tout comportement déclare, quelle que soit sa famille. */
export interface BehaviorDefinitionBase {
  readonly id: string;
  /**
   * Nombre de générations auxquelles le comportement se transmet ;
   * `INFINITE_INHERITANCE` pour toujours, `NO_INHERITANCE` pour jamais.
   */
  readonly inheritableScore: number;
  /**
   * Vrai pour un comportement que la cellule perd dès qu'il s'est déclenché,
   * même réduit au silence. Il se transmet quand même à ses descendantes.
   * Seul un comportement `lifecycle.effects` se déclenche.
   */
  readonly removeOnCast?: boolean;
  /**
   * Ce que le joueur en voit sur la plante qui le porte. Sans lui, le
   * comportement ne se montre pas. Aucune règle ne le lit.
   */
  readonly display?: BehaviorDisplay;
}

// ---------------------------------------------------------------- evolution

export interface LifeLikeBehaviorDefinition extends BehaviorDefinitionBase {
  readonly kind: "evolution.life-like";
  readonly birthNeighborCounts: ReadonlyArray<number>;
  readonly survivalNeighborCounts: ReadonlyArray<number>;
}

/**
 * Naissance d'une case dont tous les `offsets` tiennent un parent. Le motif
 * vaut dans tous les sens de la grille.
 */
export interface PatternBirthBehaviorDefinition extends BehaviorDefinitionBase {
  readonly kind: "evolution.pattern-birth";
  readonly offsets: ReadonlyArray<Readonly<CellOffset>>;
  readonly parentScope: "family" | "essence";
}

/**
 * Naissance selon la forme attribuée à la famille de la cellule pour la partie
 * en cours : la règle `evolution.pattern-birth` de cette forme est appliquée.
 */
export interface FamilyBirthBehaviorDefinition extends BehaviorDefinitionBase {
  readonly kind: "evolution.family-birth";
}

/**
 * Naissance le long de la suite que porte la cellule : la règle suit le
 * comportement `cell.relative-sequence` de la cellule, quel qu'il soit.
 */
export interface RelativeSequenceEvolutionDefinition extends BehaviorDefinitionBase {
  readonly kind: "evolution.relative-sequence";
}

/**
 * Naissance vers le waypoint du joueur : la règle suit le comportement
 * `cell.waypoint-runner` de la cellule. Seule la tête d'une ligne fait
 * naître, une case à la fois, et son nouveau-né prend sa place de tête.
 */
export interface WaypointRunEvolutionDefinition extends BehaviorDefinitionBase {
  readonly kind: "evolution.waypoint-run";
}

/**
 * Rejeton : la cellule fait naître, seule, sa pareille sur l'une des cases
 * `offsets` qui est libre, tirée au hasard. Tous les `every` cycles, comptés
 * depuis sa taille adulte.
 */
export interface SaplingEvolutionDefinition extends BehaviorDefinitionBase {
  readonly kind: "evolution.sapling";
  readonly every: number;
  readonly offsets: ReadonlyArray<Readonly<CellOffset>>;
}

/**
 * Floraison : une case libre entourée d'au moins `minimumParents` cellules de
 * l'essence, adultes et encore fertiles, voit naître leur pareille. Le même
 * cycle, chacun de ces parents fait en plus un rejeton sur l'une des cases
 * `offsets` qui est libre à côté de lui.
 *
 * Chaque parent paie une fois, pour les deux ; sans place pour son rejeton,
 * il ne paie rien.
 */
export interface BloomEvolutionDefinition extends BehaviorDefinitionBase {
  readonly kind: "evolution.bloom";
  readonly minimumParents: number;
  readonly offsets: ReadonlyArray<Readonly<CellOffset>>;
}

export type EvolutionBehaviorDefinition =
  | LifeLikeBehaviorDefinition
  | PatternBirthBehaviorDefinition
  | FamilyBirthBehaviorDefinition
  | RelativeSequenceEvolutionDefinition
  | WaypointRunEvolutionDefinition
  | SaplingEvolutionDefinition
  | BloomEvolutionDefinition;

// ------------------------------------------------------------------ weather

/**
 * Dégâts périodiques hors plage de température : `min-degree-damage` frappe
 * sous `thresholdDegrees`, `max-degree-damage` au-dessus (seuil exclu).
 */
export interface DegreeDamageBehaviorDefinition extends BehaviorDefinitionBase {
  readonly kind: "weather.min-degree-damage" | "weather.max-degree-damage";
  readonly thresholdDegrees: number;
  readonly every: number;
  readonly lifeLoss: number;
}

export type WeatherBehaviorDefinition = DegreeDamageBehaviorDefinition;

// ---------------------------------------------------------------- lifecycle

/**
 * Effets déclenchés à l'apparition, à la naissance, à chaque cycle ou à la
 * mort. Seule l'apparition n'attend pas la taille adulte : `onAppear` agit au
 * moment où la cellule arrive sur la carte, `onBirth` quand elle est adulte.
 */
export interface LifecycleEffectsDefinition extends BehaviorDefinitionBase {
  readonly kind: "lifecycle.effects";
  readonly onAppear?: ReadonlyArray<EffectDefinition>;
  readonly onBirth?: ReadonlyArray<EffectDefinition>;
  readonly onCycle?: {
    /** Période en cycles ; 1 pour agir à chaque cycle. */
    readonly every: number;
    readonly effects: ReadonlyArray<EffectDefinition>;
  };
  readonly onDeath?: ReadonlyArray<EffectDefinition>;
}

export type LifecycleBehaviorDefinition = LifecycleEffectsDefinition;

// --------------------------------------------------------------------- cell

/**
 * Modificateurs innés de la cellule qui porte ce comportement : ils agissent
 * tant qu'elle le porte et qu'elle est adulte. Une réduction de dégâts est
 * un `add` sur `damageResistance` : 1 les annule, 0.5 les divise par deux.
 */
export interface CellModifiersBehaviorDefinition extends BehaviorDefinitionBase {
  readonly kind: "cell.modifiers";
  readonly modifiers: ReadonlyArray<Readonly<ModifierDefinition>>;
}

/**
 * Suite de cases où la cellule fait naître, parcourue de naissance en
 * naissance : une case peut y revenir plusieurs fois. La cellule n'en porte
 * que la position (`sequence-cursor`).
 */
export interface RelativeSequenceDefinition extends BehaviorDefinitionBase {
  readonly kind: "cell.relative-sequence";
  readonly offsets: ReadonlyArray<Readonly<CellOffset>>;
}

/**
 * La cellule court vers le waypoint de son joueur : tant qu'elle en est la
 * tête (`runner`), elle fait naître la case suivante de sa course, puis
 * laisse sa place de tête au nouveau-né.
 */
export interface WaypointRunnerDefinition extends BehaviorDefinitionBase {
  readonly kind: "cell.waypoint-runner";
  /**
   * Cycles qu'une tête attend, depuis sa propre naissance, avant de pouvoir
   * faire naître : 1 pour une case par cycle.
   */
  readonly bufferCycles: number;
}

/**
 * Marqueur sans règle propre : d'autres règles regardent si la cellule le
 * porte (le semis à l'aveugle, par exemple).
 */
export interface PassiveBehaviorDefinition extends BehaviorDefinitionBase {
  readonly kind: "cell.passive";
}

/**
 * Ce qu'il faut pour capturer une cellule. Chaque cellule capturable porte
 * la sienne ; une nouvelle condition est une variante de plus.
 *
 * - `surrounded` : toutes ses voisines sont des cellules d'un même joueur,
 *   pendant `cycles` cycles de suite. Un cycle où ce n'est plus vrai, ou plus
 *   au même joueur, repart de zéro.
 */
export type CaptureCondition = {
  readonly type: "surrounded";
  readonly cycles: number;
};

/**
 * La cellule se capture : le joueur qui remplit `condition` en devient le
 * propriétaire, et un autre peut la lui reprendre de la même façon.
 *
 * `grants` nomme les comportements que la capture active : la cellule les
 * porte dès sa première capture et les garde ensuite, au service de son
 * propriétaire du moment.
 */
export interface CapturableBehaviorDefinition extends BehaviorDefinitionBase {
  readonly kind: "cell.capturable";
  readonly condition: CaptureCondition;
  /** Identifiants de comportements qu'une cellule peut porter. */
  readonly grants: ReadonlyArray<string>;
}

/**
 * Tant que la cellule le porte, elle vaut `points` points à son
 * propriétaire. Le score d'un joueur se déduit de ses cellules : il n'est
 * jamais ajouté ni retiré à la main.
 */
export interface ScoreBehaviorDefinition extends BehaviorDefinitionBase {
  readonly kind: "cell.score";
  readonly points: number;
}

export type BehaviorDefinition =
  | EvolutionBehaviorDefinition
  | WeatherBehaviorDefinition
  | LifecycleBehaviorDefinition
  | CellModifiersBehaviorDefinition
  | RelativeSequenceDefinition
  | WaypointRunnerDefinition
  | PassiveBehaviorDefinition
  | CapturableBehaviorDefinition
  | ScoreBehaviorDefinition;

/**
 * Comportements qu'une carte peut donner à ses cellules. Les règles
 * d'évolution et de météo appartiennent aux essences : une cellule ne les
 * porte pas.
 */
export type CellBehaviorDefinition =
  | LifecycleBehaviorDefinition
  | CellModifiersBehaviorDefinition
  | RelativeSequenceDefinition
  | WaypointRunnerDefinition
  | PassiveBehaviorDefinition
  | CapturableBehaviorDefinition
  | ScoreBehaviorDefinition;

const CELL_BEHAVIOR_KINDS: ReadonlySet<BehaviorDefinition["kind"]> = new Set<
  CellBehaviorDefinition["kind"]
>([
  "lifecycle.effects",
  "cell.modifiers",
  "cell.relative-sequence",
  "cell.waypoint-runner",
  "cell.passive",
  "cell.capturable",
  "cell.score",
]);

/** Vrai pour un comportement qu'une cellule peut porter. */
export function isCellBehaviorDefinition(
  definition: Readonly<BehaviorDefinition>,
): definition is CellBehaviorDefinition {
  return CELL_BEHAVIOR_KINDS.has(definition.kind);
}

/**
 * Semis à l'aveugle : la cellule posée n'a pas besoin d'une alliée à portée.
 * Interprété par les règles de semis ; la portée, elle, est l'attribut
 * `seedRange`.
 */
export const BLIND_SEEDING_BEHAVIOR: PassiveBehaviorDefinition = Object.freeze({
  id: "blind-seeding",
  kind: "cell.passive",
  inheritableScore: NO_INHERITANCE,
});
export const BLIND_SEEDING_BEHAVIOR_ID = BLIND_SEEDING_BEHAVIOR.id;

// ----------------------------------------------------------------- instance

/**
 * Progression propre à une cellule : la seule part d'un comportement qui
 * change au fil de la partie. Sa configuration reste dans sa définition de
 * catalogue.
 */
export type BehaviorState =
  | {
      /** Position dans une suite de naissances (`cell.relative-sequence`). */
      readonly kind: "sequence-cursor";
      readonly cursor: number;
    }
  | {
      /**
       * Capture en cours (`cell.capturable`) : le joueur qui remplit la
       * condition, et depuis combien de cycles de suite. Absent quand
       * personne ne la remplit.
       */
      readonly kind: "capture-progress";
      readonly playerId: PlayerId;
      readonly cycles: number;
    }
  | {
      /**
       * La cellule est la tête d'une course (`cell.waypoint-runner`) : c'est
       * elle qui fera naître la case suivante. Sans cet état, la cellule est
       * une traînée : elle a déjà passé la main.
       */
      readonly kind: "runner";
      /** Le cap qu'elle suit ; absent tant qu'elle n'en a pris aucun. */
      readonly course?: Readonly<RunnerCourse>;
    };

/**
 * Le cap d'une course : une droite qui part d'une case, passe par le
 * waypoint visé quand le cap a été pris, et continue au-delà.
 *
 * La position du waypoint n'y figure pas : l'état d'une cellule est public,
 * un waypoint ne l'est pas. Le cap, lui, se lit de toute façon sur la carte.
 */
export interface RunnerCourse {
  /** Index de la case d'où part la droite. */
  readonly origin: CellIndex;
  /**
   * Direction de la droite : le plus petit décalage entier qui la porte
   * (repère de la grille). La droite est ce décalage répété sans fin.
   */
  readonly heading: Readonly<CellOffset>;
  /** Rang, sur la droite, de la dernière de ses cases que la course a atteinte. */
  readonly step: number;
  /** Numéro de pose du waypoint visé : un autre numéro, et le cap est repris. */
  readonly revision: number;
}

/**
 * Comportement porté par une cellule : son identifiant de catalogue, le
 * budget d'héritage qu'il lui reste et sa progression. Forme sérialisable,
 * échangée entre les features et, à terme, avec le serveur.
 */
export interface BehaviorInstance {
  readonly behaviorId: string;
  readonly inheritanceRemaining: number;
  readonly state?: Readonly<BehaviorState>;
}

// ------------------------------------------------------- modificateurs innés

/**
 * Fonction pure : modificateurs innés déclarés par des comportements. Seuls
 * les comportements `cell.modifiers` en portent.
 */
export function innateModifiers(
  definitions: Iterable<Readonly<BehaviorDefinition>>,
): Array<Readonly<ModifierDefinition>> {
  const modifiers: Array<Readonly<ModifierDefinition>> = [];
  for (const definition of definitions) {
    if (definition.kind === "cell.modifiers") {
      modifiers.push(...definition.modifiers);
    }
  }
  return modifiers;
}

// --------------------------------------------------------------- validation

/**
 * Valide un comportement. À appeler à la frontière : le contenu d'une carte
 * créée par un joueur n'est pas digne de confiance.
 *
 * `shape` est la forme des cases de la partie : une règle d'évolution ne
 * compte pas plus de voisines qu'une case n'en a. Sans elle, ces comptes ne
 * sont pas bornés par le haut.
 */
export function validateBehaviorDefinition(
  definition: Readonly<BehaviorDefinition>,
  shape?: Pick<GridShape, "neighborOffsets">,
): void {
  if (!definition.id.trim()) {
    throw new RangeError("behavior id must not be empty");
  }
  if (
    !Number.isSafeInteger(definition.inheritableScore) ||
    definition.inheritableScore < INFINITE_INHERITANCE
  ) {
    throw new RangeError("invalid behavior inheritance score");
  }
  if (
    definition.removeOnCast !== undefined &&
    typeof definition.removeOnCast !== "boolean"
  ) {
    throw new RangeError("removeOnCast must be a boolean");
  }
  if (definition.removeOnCast && definition.kind !== "lifecycle.effects") {
    throw new RangeError("only a lifecycle behavior can be removed on cast");
  }
  if (definition.display) validateBehaviorDisplay(definition.display);
  switch (definition.kind) {
    case "evolution.life-like":
      validateNeighborCounts(definition.birthNeighborCounts, shape);
      validateNeighborCounts(definition.survivalNeighborCounts, shape);
      return;
    case "evolution.pattern-birth":
      validateOffsets(definition.offsets);
      return;
    case "evolution.sapling":
      validateInterval(definition.every);
      validateOffsets(definition.offsets);
      return;
    case "evolution.bloom":
      // Une naissance sans parent n'aurait ni camp ni prix.
      if (definition.minimumParents < 1) {
        throw new RangeError("a bloom needs at least one parent");
      }
      validateNeighborCounts([definition.minimumParents], shape);
      validateOffsets(definition.offsets);
      return;
    case "evolution.family-birth":
    case "evolution.relative-sequence":
    case "evolution.waypoint-run":
    case "cell.passive":
      return;
    case "cell.waypoint-runner":
      validateInterval(definition.bufferCycles);
      return;
    case "weather.min-degree-damage":
    case "weather.max-degree-damage":
      if (!Number.isFinite(definition.thresholdDegrees)) {
        throw new RangeError("weather threshold must be finite");
      }
      validateInterval(definition.every);
      if (!Number.isFinite(definition.lifeLoss) || definition.lifeLoss < 0) {
        throw new RangeError(
          "weather life loss must be non-negative and finite",
        );
      }
      return;
    case "lifecycle.effects":
      validateEffectDefinitions(definition.onAppear ?? []);
      validateEffectDefinitions(definition.onBirth ?? []);
      validateEffectDefinitions(definition.onDeath ?? []);
      if (definition.onCycle) {
        validateInterval(definition.onCycle.every);
        validateEffectDefinitions(definition.onCycle.effects);
      }
      return;
    case "cell.modifiers":
      validateCellModifiers(definition.modifiers);
      return;
    case "cell.relative-sequence":
      validateSequence(definition.offsets);
      definition.offsets.forEach(validateEffectTarget);
      return;
    case "cell.capturable":
      validateCaptureCondition(definition.condition);
      if (
        new Set(definition.grants).size !== definition.grants.length ||
        definition.grants.some((id) => !id.trim() || id === definition.id)
      ) {
        throw new RangeError(
          "granted behavior ids must be unique, non-empty and not the behavior itself",
        );
      }
      return;
    case "cell.score":
      if (!Number.isSafeInteger(definition.points) || definition.points < 0) {
        throw new RangeError("score points must be a non-negative integer");
      }
      return;
    default:
      throw new RangeError(
        `unknown behavior kind: ${String((definition as { kind: unknown }).kind)}`,
      );
  }
}

/** Valide un comportement donné à une cellule par une carte. */
export function validateCellBehaviorDefinition(
  definition: Readonly<CellBehaviorDefinition>,
): void {
  // Ce qui arrive d'un client n'a pas forcément le type qu'il annonce.
  if (!CELL_BEHAVIOR_KINDS.has(definition.kind)) {
    throw new RangeError(
      `a cell cannot carry a behavior of kind ${String(definition.kind)}`,
    );
  }
  validateBehaviorDefinition(definition);
}

function validateCaptureCondition(condition: Readonly<CaptureCondition>): void {
  switch (condition.type) {
    case "surrounded":
      validateInterval(condition.cycles);
      return;
    default:
      throw new RangeError(
        `unknown capture condition: ${String((condition as { type: unknown }).type)}`,
      );
  }
}

/** Un modificateur inné se porte sur une cellule : pas d'attribut de case. */
export function validateCellModifiers(
  modifiers: ReadonlyArray<Readonly<ModifierDefinition>>,
): void {
  for (const modifier of modifiers) {
    validateModifierDefinition(modifier);
    if (!isCellAttributeId(modifier.attribute)) {
      throw new RangeError(
        `${modifier.attribute} is not a cell attribute: a cell cannot carry it`,
      );
    }
  }
}

/** Une suite se parcourt dans l'ordre : elle peut repasser par un décalage. */
function validateSequence(offsets: ReadonlyArray<Readonly<CellOffset>>): void {
  if (offsets.length === 0) throw new RangeError("offsets must not be empty");
  for (const { x, y } of offsets) {
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) {
      throw new RangeError("offsets must be safe integers");
    }
  }
}

/** Un ensemble de cases : chaque décalage n'y figure qu'une fois. */
function validateOffsets(offsets: ReadonlyArray<Readonly<CellOffset>>): void {
  validateSequence(offsets);
  const keys = new Set<string>();
  for (const { x, y } of offsets) {
    const key = `${x},${y}`;
    if (keys.has(key)) throw new RangeError("offsets must be unique");
    keys.add(key);
  }
}

function validateNeighborCounts(
  counts: ReadonlyArray<number>,
  shape?: Pick<GridShape, "neighborOffsets">,
): void {
  const most = shape?.neighborOffsets.length ?? Number.MAX_SAFE_INTEGER;
  const unique = new Set(counts);
  if (
    unique.size !== counts.length ||
    counts.some(
      (value) => !Number.isSafeInteger(value) || value < 0 || value > most,
    )
  ) {
    throw new RangeError(
      shape
        ? `neighbor counts must be unique integers from 0 to ${most}`
        : "neighbor counts must be unique non-negative integers",
    );
  }
}

function validateInterval(every: number): void {
  if (!Number.isSafeInteger(every) || every <= 0) {
    throw new RangeError("behavior interval must be a positive safe integer");
  }
}
