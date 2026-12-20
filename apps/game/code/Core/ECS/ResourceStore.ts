import type { ResourceType } from "./ComponentType";

export class ResourceStore {
  private readonly resources = new Map<symbol, unknown>();

  has<T>(type: ResourceType<T>): boolean {
    return this.resources.has(type.key);
  }

  add<T>(type: ResourceType<T>, resource: T): void {
    if (this.resources.has(type.key)) {
      throw new Error(`Resource ${type.description} is already registered`);
    }
    this.resources.set(type.key, resource);
  }

  set<T>(type: ResourceType<T>, resource: T): void {
    this.resources.set(type.key, resource);
  }

  get<T>(type: ResourceType<T>): T {
    if (!this.resources.has(type.key)) {
      throw new Error(`Resource ${type.description} is not registered`);
    }
    return this.resources.get(type.key) as T;
  }

  tryGet<T>(type: ResourceType<T>): T | undefined {
    return this.resources.get(type.key) as T | undefined;
  }

  remove<T>(type: ResourceType<T>): boolean {
    return this.resources.delete(type.key);
  }

  clear(): void {
    this.resources.clear();
  }
}
