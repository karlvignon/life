/**
 * Un modèle de vue publié par un système de phase `Render` et lu par un
 * composant : le seul passage du monde ECS vers l'interface. Le système
 * `set`, le composant s'abonne ; aucun des deux ne connaît l'autre.
 */
export class ViewStore<Value> {
  private readonly listeners = new Set<() => void>();

  constructor(
    private value: Value,
    /** Deux valeurs égales ne réveillent personne ; l'identité par défaut. */
    private readonly isEqual: (
      previous: Value,
      next: Value,
    ) => boolean = Object.is,
  ) {}

  readonly get = (): Value => this.value;

  /** Publie une valeur. Un système l'appelle à chaque frame sans coût. */
  set(next: Value): void {
    if (this.isEqual(this.value, next)) return;
    this.value = next;
    for (const listener of [...this.listeners]) listener();
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
}
