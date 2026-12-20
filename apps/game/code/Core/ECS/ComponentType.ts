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

export function defineComponent<T>(description: string): ComponentType<T> {
  return Object.freeze({
    key: Symbol(description),
    description,
  }) as ComponentType<T>;
}

export function defineResource<T>(description: string): ResourceType<T> {
  return Object.freeze({
    key: Symbol(description),
    description,
  }) as ResourceType<T>;
}
