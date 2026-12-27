import {
  isStoredCellAttributeId,
  type ModifiableAttributeId,
  type StoredCellAttributeId,
} from "./attributes";
import type { EssenceId } from "./essences";
import type { CellOffset } from "./map/grid";
import {
  validateModifierDefinition,
  validateModifierLifetime,
  type ModifierLifetime,
  type ModifierOperation,
} from "./modifiers";

/**
 * Case visée par un effet, relative à la cellule source et tournée avec elle.
 * `{ x: 0, y: 0 }` vise la source elle-même.
 */
export type EffectTarget = Readonly<CellOffset>;

/**
 * Effet déclaré par un comportement. Trois natures :
 *
 * - instantané (`attribute:add`, `damage`, `heal`) : écrit la base d'un
 *   attribut, une fois ;
 * - à durée (`modifier:add`, `modifier:remove`) : pose ou retire un
 *   modificateur, sans toucher la base. Un attribut de case se pose sur la
 *   case visée, même vide ; un attribut de cellule sur la cellule qui
 *   l'occupe, et l'effet est sans suite si la case est vide ;
 * - de monde (`spawn-essence`, `drop-spore`) : hors attributs. `drop-spore`
 *   laisse sur la case visée un spore de l'équipe de la source, si la case
 *   est libre.
 *
 * Empilement d'un modificateur, identifié par son nom (`key`), sa source et
 * sa cible :
 *
 * - le reposer (même nom, même source, même cible) remplace le précédent et
 *   repart sur sa nouvelle durée : il ne se cumule jamais avec lui-même ;
 * - deux sources différentes, ou deux noms différents, se cumulent.
 */
export type EffectDefinition =
  | {
      readonly type: "spawn-essence";
      readonly target: EffectTarget;
      readonly essenceId: EssenceId;
      readonly collision?: "if-empty" | "replace";
      readonly inheritSourceBehaviors?: boolean;
    }
  | {
      readonly type: "drop-spore";
      readonly target: EffectTarget;
    }
  | {
      /**
       * `damage` est réduit par `damageResistance` (voir `resolveDamage`) ;
       * `heal` plafonne à `maximumLife` courant.
       */
      readonly type: "damage" | "heal";
      readonly target: EffectTarget;
      readonly amount: number;
    }
  | {
      /**
       * Ajoute à la base, dans les bornes de l'attribut : `life` ne dépasse
       * pas `maximumLife` courant, et baisser `maximumLife` rabote `life`.
       */
      readonly type: "attribute:add";
      readonly target: EffectTarget;
      readonly attribute: StoredCellAttributeId;
      readonly value: number;
    }
  | {
      readonly type: "modifier:add";
      readonly target: EffectTarget;
      /** Nom du modificateur : `modifier:remove` le retire par ce nom. */
      readonly key: string;
      readonly attribute: ModifiableAttributeId;
      readonly operation: ModifierOperation;
      readonly value: number;
      /** `while-source-alive` par défaut. */
      readonly lifetime?: ModifierLifetime;
    }
  | {
      readonly type: "modifier:remove";
      readonly target: EffectTarget;
      readonly key: string;
      /** `self` (défaut) ne retire que les modificateurs posés par la source. */
      readonly source?: "self" | "any";
    };

/**
 * Calcul unique des dégâts : ce qu'un coup de `amount` retire réellement à
 * une cible de résistance `damageResistance`. Jamais négatif : un coup ne
 * soigne pas, même amplifié ou de montant négatif.
 */
export function resolveDamage(
  amount: number,
  damageResistance: number,
): number {
  return Math.max(0, amount) * Math.max(0, 1 - damageResistance);
}

/** Ce qu'un coup laisse à sa cible, et ce que chaque gardien en prend. */
export interface DamageSplit {
  /** Part du coup qui reste à la cible, avant sa résistance. */
  readonly kept: number;
  /** Part de chaque gardien, dans l'ordre des poids, avant sa résistance. */
  readonly redirected: ReadonlyArray<number>;
}

/**
 * Partage unique d'un coup entre sa cible et ceux qui la gardent.
 *
 * `guard` est la part détournée (valeur courante de l'attribut sur la case
 * de la cible) ; elle se répartit entre les gardiens au prorata de leur
 * `weight`, ce que chacun apporte à cette garde. Rien n'est détourné sans
 * gardien de poids positif. La somme des parts vaut toujours le coup.
 */
export function splitDamage(
  amount: number,
  guard: number,
  weights: ReadonlyArray<number>,
): DamageSplit {
  const hit = Math.max(0, amount);
  const shares = weights.map((weight) => Math.max(0, weight));
  const total = shares.reduce((sum, weight) => sum + weight, 0);
  const diverted = hit * Math.min(1, Math.max(0, guard));
  if (total === 0 || diverted === 0) {
    return { kept: hit, redirected: weights.map(() => 0) };
  }
  const redirected = shares.map((weight) => (diverted * weight) / total);
  return {
    kept: hit - redirected.reduce((sum, part) => sum + part, 0),
    redirected,
  };
}

/**
 * Bornes d'un effet. Une carte créée par un joueur arrive du client : rien
 * de ce qu'elle déclare n'est accepté hors de ces limites.
 */
export const EFFECT_LIMITS = Object.freeze({
  /** Valeur absolue maximale de chaque coordonnée d'une cible. */
  reach: 10,
  /** Valeur absolue maximale d'un montant ou d'une valeur. */
  magnitude: 1_000_000,
  /** Nombre maximal d'effets déclenchés par un même événement. */
  effectsPerTrigger: 64,
});

export function validateEffectTarget(target: Readonly<CellOffset>): void {
  for (const coordinate of [target.x, target.y]) {
    if (
      !Number.isSafeInteger(coordinate) ||
      Math.abs(coordinate) > EFFECT_LIMITS.reach
    ) {
      throw new RangeError(
        `effect target must be an integer offset within ${EFFECT_LIMITS.reach} cells`,
      );
    }
  }
}

export function validateEffectDefinition(
  effect: Readonly<EffectDefinition>,
): void {
  validateEffectTarget(effect.target);
  switch (effect.type) {
    case "spawn-essence":
      if (!effect.essenceId.trim()) {
        throw new RangeError("spawned essence id must not be empty");
      }
      return;
    case "drop-spore":
      return;
    case "damage":
    case "heal":
      if (!Number.isFinite(effect.amount) || effect.amount < 0) {
        throw new RangeError(`${effect.type} amount must be non-negative`);
      }
      validateMagnitude(effect.amount);
      return;
    case "attribute:add":
      if (!isStoredCellAttributeId(effect.attribute)) {
        throw new RangeError(
          `${String(effect.attribute)} has no stored base to add to`,
        );
      }
      if (!Number.isFinite(effect.value)) {
        throw new RangeError("attribute:add value must be finite");
      }
      validateMagnitude(effect.value);
      return;
    case "modifier:add":
      validateKey(effect.key);
      validateModifierDefinition(effect);
      validateMagnitude(effect.value);
      if (effect.lifetime) validateModifierLifetime(effect.lifetime);
      return;
    case "modifier:remove":
      validateKey(effect.key);
      return;
    default:
      throw new RangeError(
        `unknown effect type: ${String((effect as { type: unknown }).type)}`,
      );
  }
}

/** Valide les effets déclenchés par un même événement, et leur nombre. */
export function validateEffectDefinitions(
  effects: ReadonlyArray<Readonly<EffectDefinition>>,
): void {
  if (effects.length > EFFECT_LIMITS.effectsPerTrigger) {
    throw new RangeError(
      `a trigger cannot declare more than ${EFFECT_LIMITS.effectsPerTrigger} effects`,
    );
  }
  for (const effect of effects) validateEffectDefinition(effect);
}

function validateKey(key: string): void {
  if (!key.trim()) throw new RangeError("modifier key must not be empty");
}

function validateMagnitude(value: number): void {
  if (Math.abs(value) > EFFECT_LIMITS.magnitude) {
    throw new RangeError(
      `effect value must stay within ±${EFFECT_LIMITS.magnitude}`,
    );
  }
}
