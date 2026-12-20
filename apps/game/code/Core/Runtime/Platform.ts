import type { Container } from "pixi.js";

export interface PlatformPointerPress {
  readonly button: number;
  readonly x: number;
  readonly y: number;
  /** Objet d'affichage touché, pour distinguer l'interface de la carte. */
  readonly target: Container | null;
}

/**
 * Frontière entre le runtime ECS et l'hôte (PixiJS + navigateur).
 * Une implémentation factice suffit pour exécuter le jeu sans navigateur.
 */
export interface GamePlatform {
  readonly stage: Container;
  getScreenSize(): { width: number; height: number };
  getFps(): number;
  /** Position globale du pointeur, ou null s'il est hors de la surface. */
  getPointerPosition(): { x: number; y: number } | null;
  /** Objet d'affichage interactif situé sous une position écran. */
  hitTest(x: number, y: number): Container | null;
  onPointerDown(handler: (press: PlatformPointerPress) => void): () => void;
  /** Touches enfoncées, déjà filtrées (répétitions, champs de saisie). */
  onKeyDown(handler: (code: string) => void): () => void;
  /** Touches actuellement maintenues (KeyboardEvent.code). */
  getHeldKeys(): ReadonlySet<string>;
}
