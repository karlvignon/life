import type { GamePlatform, HitTarget, PlatformPointerPress } from "./Platform";

/** Plateforme pilotable par code : exécute le jeu sans navigateur. */
export class FakePlatform implements GamePlatform {
  pointer: { x: number; y: number } | null = null;
  /** Cible renvoyée par `hitTest` : simule un panneau sous le pointeur. */
  pointerTarget: HitTarget | null = null;
  fps = 60;
  private readonly heldKeys = new Set<string>();
  private readonly pointerHandlers = new Set<
    (press: PlatformPointerPress) => void
  >();
  private readonly keyHandlers = new Set<(code: string) => void>();
  private readonly heldButtons = new Set<number>();
  private readonly wheelHandlers = new Set<(notches: number) => void>();

  constructor(
    private width = 320,
    private height = 240,
  ) {}

  get listenerCount(): number {
    return (
      this.pointerHandlers.size +
      this.keyHandlers.size +
      this.wheelHandlers.size
    );
  }

  getScreenSize(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  getFps(): number {
    return this.fps;
  }

  getPointerPosition(): { x: number; y: number } | null {
    return this.pointer;
  }

  hitTest(): HitTarget | null {
    return this.pointerTarget;
  }

  onPointerDown(handler: (press: PlatformPointerPress) => void): () => void {
    this.pointerHandlers.add(handler);
    return () => this.pointerHandlers.delete(handler);
  }

  onKeyDown(handler: (code: string) => void): () => void {
    this.keyHandlers.add(handler);
    return () => this.keyHandlers.delete(handler);
  }

  getHeldButtons(): ReadonlySet<number> {
    return this.heldButtons;
  }

  onWheel(handler: (notches: number) => void): () => void {
    this.wheelHandlers.add(handler);
    return () => this.wheelHandlers.delete(handler);
  }

  /** Tourne la molette de `notches` crans au-dessus de la surface. */
  wheel(notches: number): void {
    for (const handler of this.wheelHandlers) handler(notches);
  }

  /** Tient des boutons du pointeur jusqu'à `releaseButtons`. */
  holdButtons(...buttons: number[]): void {
    for (const button of buttons) this.heldButtons.add(button);
  }

  /** Relâche les boutons donnés, ou tous sans argument. */
  releaseButtons(...buttons: number[]): void {
    if (buttons.length === 0) this.heldButtons.clear();
    for (const button of buttons) this.heldButtons.delete(button);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  /** Déplace le pointeur puis simule un appui à cette position. */
  press(x: number, y: number, button = 0): void {
    this.pointer = { x, y };
    for (const handler of this.pointerHandlers) {
      handler({ button, x, y, target: this.pointerTarget });
    }
  }

  pressKey(code: string): void {
    for (const handler of this.keyHandlers) handler(code);
  }

  getHeldKeys(): ReadonlySet<string> {
    return this.heldKeys;
  }

  /** Maintient des touches enfoncées jusqu'à `releaseKeys`. */
  holdKeys(...codes: string[]): void {
    for (const code of codes) this.heldKeys.add(code);
  }

  /** Relâche les touches données, ou toutes sans argument. */
  releaseKeys(...codes: string[]): void {
    if (codes.length === 0) this.heldKeys.clear();
    for (const code of codes) this.heldKeys.delete(code);
  }
}
