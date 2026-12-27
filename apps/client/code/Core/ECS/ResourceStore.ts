import type { AccessProbe, ResourceType } from "./ComponentType";

export class ResourceStore {
  private readonly resources = new Map<symbol, unknown>();
  /** Outil de test : voir `World.accessProbe`. */
  accessProbe: AccessProbe | null = null;

  has<T>(type: ResourceType<T>): boolean {
    this.accessProbe?.note(type, "read");
    return this.resources.has(type.key);
  }

  add<T>(type: ResourceType<T>, resource: T): void {
    this.accessProbe?.note(type, "write");
    if (this.resources.has(type.key)) {
      throw new Error(`Resource ${type.description} is already registered`);
    }
    this.resources.set(type.key, resource);
  }

  set<T>(type: ResourceType<T>, resource: T): void {
    this.accessProbe?.note(type, "write");
    this.resources.set(type.key, resource);
  }

  get<T>(type: ResourceType<T>): T {
    this.accessProbe?.note(type, "read");
    if (!this.resources.has(type.key)) {
      throw new Error(`Resource ${type.description} is not registered`);
    }
    return this.resources.get(type.key) as T;
  }

  tryGet<T>(type: ResourceType<T>): T | undefined {
    this.accessProbe?.note(type, "read");
    return this.resources.get(type.key) as T | undefined;
  }

  remove<T>(type: ResourceType<T>): boolean {
    this.accessProbe?.note(type, "write");
    return this.resources.delete(type.key);
  }

  clear(): void {
    this.resources.clear();
  }
}
