import type { Application, Container, FederatedPointerEvent } from "pixi.js";
import type {
  GamePlatform,
  PlatformPointerPress,
} from "@/client/code/Core/Runtime/Platform";

/** Adapte une Application Pixi et le DOM au contrat GamePlatform. */
export class PixiPlatform implements GamePlatform {
  private pointerInside = false;
  private readonly onPointerEnter = (): void => {
    this.pointerInside = true;
  };
  private readonly onPointerLeave = (): void => {
    this.pointerInside = false;
  };
  private readonly heldKeys = new Set<string>();
  private readonly onHeldKeyDown = (event: KeyboardEvent): void => {
    // Cmd avale les keyup sous macOS : on repart d'un état vide.
    if (event.metaKey) {
      this.heldKeys.clear();
      return;
    }
    if (event.ctrlKey || event.altKey || isKeyboardInputTarget(event.target)) {
      return;
    }
    this.heldKeys.add(event.code);
  };
  private readonly onHeldKeyUp = (event: KeyboardEvent): void => {
    this.heldKeys.delete(event.code);
  };
  /** Une fenêtre sans focus ne reçoit plus les keyup. */
  private readonly onWindowBlur = (): void => {
    this.heldKeys.clear();
    this.heldButtons.clear();
  };

  private readonly heldButtons = new Set<number>();
  private readonly onButtonDown = (event: PointerEvent): void => {
    this.heldButtons.add(event.button);
  };
  private readonly onButtonUp = (event: PointerEvent): void => {
    this.heldButtons.delete(event.button);
  };

  /** Le clic droit est une commande du jeu : pas de menu du navigateur. */
  private readonly onContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  constructor(private readonly app: Application) {
    this.app.canvas.addEventListener("contextmenu", this.onContextMenu);
    this.app.canvas.addEventListener("pointerenter", this.onPointerEnter);
    this.app.canvas.addEventListener("pointermove", this.onPointerEnter);
    this.app.canvas.addEventListener("pointerleave", this.onPointerLeave);
    window.addEventListener("keydown", this.onHeldKeyDown);
    window.addEventListener("keyup", this.onHeldKeyUp);
    window.addEventListener("blur", this.onWindowBlur);
    this.app.canvas.addEventListener("pointerdown", this.onButtonDown);
    window.addEventListener("pointerup", this.onButtonUp);
  }

  getScreenSize(): { width: number; height: number } {
    return {
      width: this.app.screen.width,
      height: this.app.screen.height,
    };
  }

  getFps(): number {
    return this.app.ticker.FPS;
  }

  getPointerPosition(): { x: number; y: number } | null {
    if (!this.pointerInside) return null;
    const { x, y } = this.app.renderer.events.pointer.global;
    return { x, y };
  }

  hitTest(x: number, y: number): Container | null {
    return this.app.renderer.events.rootBoundary.hitTest(x, y) ?? null;
  }

  onPointerDown(handler: (press: PlatformPointerPress) => void): () => void {
    const listener = (event: FederatedPointerEvent): void => {
      handler({
        button: event.button,
        x: event.global.x,
        y: event.global.y,
        target: (event.target as Container | null) ?? null,
      });
    };
    const dispatch = this.app.renderer.events.rootBoundary.dispatch;
    dispatch.on("pointerdown", listener);
    return () => dispatch.off("pointerdown", listener);
  }

  getHeldButtons(): ReadonlySet<number> {
    return this.heldButtons;
  }

  onWheel(handler: (notches: number) => void): () => void {
    const listener = (event: WheelEvent): void => {
      handler(wheelNotches(event));
    };
    this.app.canvas.addEventListener("wheel", listener, { passive: true });
    return () => this.app.canvas.removeEventListener("wheel", listener);
  }

  onKeyDown(handler: (code: string) => void): () => void {
    const listener = (event: KeyboardEvent): void => {
      if (
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isKeyboardInputTarget(event.target)
      ) {
        return;
      }
      handler(event.code);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }

  getHeldKeys(): ReadonlySet<string> {
    return this.heldKeys;
  }

  destroy(): void {
    this.app.canvas.removeEventListener("contextmenu", this.onContextMenu);
    this.app.canvas.removeEventListener("pointerenter", this.onPointerEnter);
    this.app.canvas.removeEventListener("pointermove", this.onPointerEnter);
    this.app.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    window.removeEventListener("keydown", this.onHeldKeyDown);
    window.removeEventListener("keyup", this.onHeldKeyUp);
    window.removeEventListener("blur", this.onWindowBlur);
    this.app.canvas.removeEventListener("pointerdown", this.onButtonDown);
    window.removeEventListener("pointerup", this.onButtonUp);
  }
}

/** Un cran de molette de souris, en pixels de défilement. */
const WHEEL_NOTCH_PIXELS = 100;

/** Crans d'un évènement de molette, quelle que soit l'unité du navigateur. */
function wheelNotches(event: WheelEvent): number {
  if (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL) {
    return event.deltaY / WHEEL_NOTCH_PIXELS;
  }
  // En lignes ou en pages : un évènement est un cran.
  return Math.sign(event.deltaY);
}

function isKeyboardInputTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement)
  );
}
