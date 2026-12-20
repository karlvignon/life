import { Container } from "pixi.js";
import type { GamePlatform, PlatformPointerPress } from "./Platform";

/** Plateforme pilotable par code : exécute le jeu sans navigateur. */
export class FakePlatform implements GamePlatform {
  readonly stage = new Container();
  pointer: { x: number; y: number } | null = null;
  /** Cible renvoyée par `hitTest` : simule un panneau sous le pointeur. */
  pointerTarget: Container | null = null;
  fps = 60;
  private readonly heldKeys = new Set<string>();
  private readonly pointerHandlers = new Set<
    (press: PlatformPointerPress) => void
  >();
  private readonly keyHandlers = new Set<(code: string) => void>();

  constructor(
    private width = 320,
    private height = 240,
  ) {}

  get listenerCount(): number {
    return this.pointerHandlers.size + this.keyHandlers.size;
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

  hitTest(): Container | null {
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
