/**
 * Objet d'affichage vu de la simulation : opaque, seule sa filiation est lue
 * pour savoir si le pointeur survole l'interface.
 */
export interface HitTarget {
  readonly parent?: HitTarget | null;
}

export interface PlatformPointerPress {
  readonly button: number;
  readonly x: number;
  readonly y: number;
  /** Objet d'affichage touché, pour distinguer l'interface de la carte. */
  readonly target: HitTarget | null;
}

/**
 * Frontière entre le runtime ECS et l'hôte (navigateur, serveur, test).
 * Aucun type d'affichage n'y figure : la simulation tourne sans renderer, et
 * une implémentation factice suffit pour l'exécuter hors navigateur.
 */
export interface GamePlatform {
  getScreenSize(): { width: number; height: number };
  getFps(): number;
  /** Position globale du pointeur, ou null s'il est hors de la surface. */
  getPointerPosition(): { x: number; y: number } | null;
  /** Objet d'affichage interactif situé sous une position écran. */
  hitTest(x: number, y: number): HitTarget | null;
  onPointerDown(handler: (press: PlatformPointerPress) => void): () => void;
  /** Boutons du pointeur actuellement tenus (MouseEvent.button). */
  getHeldButtons(): ReadonlySet<number>;
  /**
   * Molette tournée, en crans : positifs quand elle tourne vers le joueur.
   * Core l'ignore quand le pointeur survole un panneau : elle est pour lui.
   */
  onWheel(handler: (notches: number) => void): () => void;
  /** Touches enfoncées, déjà filtrées (répétitions, champs de saisie). */
  onKeyDown(handler: (code: string) => void): () => void;
  /** Touches actuellement maintenues (KeyboardEvent.code). */
  getHeldKeys(): ReadonlySet<string>;
}
