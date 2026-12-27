import type {
  GamePlatform,
  HitTarget,
  PlatformPointerPress,
} from "@/client/code/Core/Runtime/Platform";

/**
 * Adapte le DOM au contrat GamePlatform. La scène 3D remplit `surface` ;
 * l'interface React la recouvre, et seuls ses éléments marqués `data-ui`
 * prennent le pointeur (`globals.css`). Tout ce que le pointeur touche hors
 * de la scène est donc de l'interface, y compris ce qu'une primitive monte
 * à part dans le document (modale, liste déroulante). `ui` est la cible
 * rendue pour elle : la vue de Core l'inscrit parmi les racines d'interface.
 */
export class DomPlatform implements GamePlatform {
  /** Ce que touche le pointeur quand il est sur l'interface. */
  readonly ui: HitTarget = {};
  /** Images par seconde, tenues à jour par la boucle de jeu. */
  fps = 60;

  private pointer: { x: number; y: number } | null = null;
  private readonly heldKeys = new Set<string>();

  private readonly onPointerMove = (event: PointerEvent): void => {
    this.pointer = this.toSurface(event);
  };
  private readonly onPointerLeave = (): void => {
    this.pointer = null;
  };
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
    this.pointer = this.toSurface(event);
    // Un bouton enfoncé sur un panneau ne tient rien sur la carte.
    if (!this.isOverUi(event.target)) this.heldButtons.add(event.button);
  };
  private readonly onButtonUp = (event: PointerEvent): void => {
    this.heldButtons.delete(event.button);
  };
  /** Le clic molette fait tourner la caméra : pas de défilement automatique. */
  private readonly onMouseDown = (event: MouseEvent): void => {
    if (event.button === 1 && !this.isOverUi(event.target))
      event.preventDefault();
  };
  /** Le clic droit est une commande du jeu : pas de menu du navigateur. */
  private readonly onContextMenu = (event: Event): void => {
    if (!this.isOverUi(event.target)) event.preventDefault();
  };

  constructor(private readonly surface: HTMLElement) {
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerdown", this.onButtonDown);
    window.addEventListener("pointerup", this.onButtonUp);
    window.addEventListener("mousedown", this.onMouseDown);
    document.documentElement.addEventListener(
      "pointerleave",
      this.onPointerLeave,
    );
    window.addEventListener("keydown", this.onHeldKeyDown);
    window.addEventListener("keyup", this.onHeldKeyUp);
    window.addEventListener("blur", this.onWindowBlur);
    window.addEventListener("contextmenu", this.onContextMenu);
  }

  getScreenSize(): { width: number; height: number } {
    return {
      width: this.surface.clientWidth,
      height: this.surface.clientHeight,
    };
  }

  getFps(): number {
    return this.fps;
  }

  getPointerPosition(): { x: number; y: number } | null {
    return this.pointer;
  }

  hitTest(x: number, y: number): HitTarget | null {
    const bounds = this.surface.getBoundingClientRect();
    const element = document.elementFromPoint(x + bounds.left, y + bounds.top);
    return this.isOverUi(element) ? this.ui : null;
  }

  onPointerDown(handler: (press: PlatformPointerPress) => void): () => void {
    const listener = (event: PointerEvent): void => {
      handler({
        button: event.button,
        ...this.toSurface(event),
        target: this.isOverUi(event.target) ? this.ui : null,
      });
    };
    window.addEventListener("pointerdown", listener);
    return () => window.removeEventListener("pointerdown", listener);
  }

  getHeldButtons(): ReadonlySet<number> {
    return this.heldButtons;
  }

  onWheel(handler: (notches: number) => void): () => void {
    const listener = (event: WheelEvent): void => {
      handler(wheelNotches(event));
    };
    window.addEventListener("wheel", listener, { passive: true });
    return () => window.removeEventListener("wheel", listener);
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
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerdown", this.onButtonDown);
    window.removeEventListener("pointerup", this.onButtonUp);
    window.removeEventListener("mousedown", this.onMouseDown);
    document.documentElement.removeEventListener(
      "pointerleave",
      this.onPointerLeave,
    );
    window.removeEventListener("keydown", this.onHeldKeyDown);
    window.removeEventListener("keyup", this.onHeldKeyUp);
    window.removeEventListener("blur", this.onWindowBlur);
    window.removeEventListener("contextmenu", this.onContextMenu);
  }

  /** Vrai si ce que touche le pointeur n'est pas la scène. */
  private isOverUi(target: EventTarget | null): boolean {
    return !(target instanceof Node && this.surface.contains(target));
  }

  /** Position d'un évènement dans le repère de la surface de jeu. */
  private toSurface(event: PointerEvent): { x: number; y: number } {
    const bounds = this.surface.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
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
