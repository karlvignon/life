declare const componentTypeBrand: unique symbol;
declare const resourceTypeBrand: unique symbol;

export interface ComponentType<T> {
  readonly key: symbol;
  readonly description: string;
  readonly [componentTypeBrand]: T;
}

export interface ResourceType<T> {
  readonly key: symbol;
  readonly description: string;
  readonly [resourceTypeBrand]: T;
}

export type AccessType = ComponentType<unknown> | ResourceType<unknown>;

/**
 * Composant sans donnée : seule sa présence compte (mort, nouveau-né…). Poser
 * ou retirer un tag est un changement structurel, comme pour tout composant.
 */
export type TagType = ComponentType<true>;

/**
 * Un composant et sa valeur, prêts à être posés. Une feature décrit ainsi ce
 * qu'elle apporte à une entité sans la créer elle-même.
 */
export interface ComponentEntry<T = unknown> {
  readonly type: ComponentType<T>;
  readonly value: T;
}

export function componentEntry<T>(
  type: ComponentType<T>,
  value: T,
): ComponentEntry<T> {
  return { type, value };
}

export type AccessMode = "read" | "write";

/**
 * Sonde d'accès, installée en test pour comparer ce qu'un système touche à
 * ce qu'il déclare (voir `Testing/AccessRecorder`). Absente en jeu.
 */
export interface AccessProbe {
  note(type: AccessType, mode: AccessMode): void;
  /** Portée courante, à rendre à `enter` pour une mutation différée. */
  capture(): unknown;
  /** Entre dans une portée et renvoie la précédente. */
  enter(scope: unknown): unknown;
}

export function defineComponent<T>(description: string): ComponentType<T> {
  return Object.freeze({
    key: Symbol(description),
    description,
  }) as ComponentType<T>;
}

export function defineTag(description: string): TagType {
  return defineComponent<true>(description);
}

export function defineResource<T>(description: string): ResourceType<T> {
  return Object.freeze({
    key: Symbol(description),
    description,
  }) as ResourceType<T>;
}
