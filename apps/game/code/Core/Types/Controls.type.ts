export const GAME_COMMANDS = {
  placeSelectedCard: "placement:place-selected-card",
  rotatePlacementClockwise: "placement:rotate-clockwise",
  placeWaypoint: "waypoint:place",
  panCameraUp: "camera:pan-up",
  panCameraDown: "camera:pan-down",
  panCameraLeft: "camera:pan-left",
  panCameraRight: "camera:pan-right",
  zoomCameraIn: "camera:zoom-in",
  zoomCameraOut: "camera:zoom-out",
} as const;

export type GameCommand = (typeof GAME_COMMANDS)[keyof typeof GAME_COMMANDS];

export interface KeyboardControlBinding {
  readonly kind: "keyboard";
  /** Touche physique (KeyboardEvent.code). */
  readonly code: string;
  /** Exige Maj enfoncée ; sinon la commande exige Maj relâchée. */
  readonly shift?: boolean;
  readonly label: string;
}

export interface PointerControlBinding {
  readonly kind: "pointer";
  readonly button: number;
  readonly label: string;
}

export type ControlBinding = KeyboardControlBinding | PointerControlBinding;

function keyboard(
  code: string,
  label: string,
  modifiers: { readonly shift?: boolean } = {},
): KeyboardControlBinding {
  return Object.freeze({ kind: "keyboard", code, ...modifiers, label });
}

function pointer(button: number, label: string): PointerControlBinding {
  return Object.freeze({ kind: "pointer", button, label });
}

/**
 * Catalogue des entrées du jeu : seul endroit où une commande est associée à
 * une touche ou à un bouton. Les systèmes désignent une commande par son
 * identifiant `GAME_COMMANDS` et ne nomment jamais de touche eux-mêmes.
 */
export const DEFAULT_GAME_CONTROLS = Object.freeze({
  [GAME_COMMANDS.placeSelectedCard]: pointer(0, "Left click"),
  [GAME_COMMANDS.rotatePlacementClockwise]: keyboard("KeyR", "R"),
  [GAME_COMMANDS.placeWaypoint]: pointer(2, "Right click"),
  [GAME_COMMANDS.panCameraUp]: keyboard("ArrowUp", "↑"),
  [GAME_COMMANDS.panCameraDown]: keyboard("ArrowDown", "↓"),
  [GAME_COMMANDS.panCameraLeft]: keyboard("ArrowLeft", "←"),
  [GAME_COMMANDS.panCameraRight]: keyboard("ArrowRight", "→"),
  [GAME_COMMANDS.zoomCameraIn]: keyboard("ArrowUp", "Shift + ↑", {
    shift: true,
  }),
  [GAME_COMMANDS.zoomCameraOut]: keyboard("ArrowDown", "Shift + ↓", {
    shift: true,
  }),
}) satisfies Readonly<Record<GameCommand, ControlBinding>>;

/** Liaison de chaque commande ; son type (clavier, pointeur) vient du catalogue. */
export type GameControls = {
  readonly [Command in GameCommand]: (typeof DEFAULT_GAME_CONTROLS)[Command];
};

export type KeyboardGameCommand = {
  [Command in GameCommand]: GameControls[Command] extends KeyboardControlBinding
    ? Command
    : never;
}[GameCommand];

export type GameControlsConfig = {
  readonly [Command in GameCommand]?: GameControls[Command];
};

/** État clavier de la frame, tel que l'expose `InputState`. */
export interface KeyboardInput {
  readonly keysHeld: ReadonlySet<string>;
  readonly keysPressed: ReadonlyArray<string>;
}

export function resolveGameControls(
  overrides: GameControlsConfig = {},
): GameControls {
  const resolved: Partial<Record<GameCommand, ControlBinding>> = {};
  for (const command of Object.values(GAME_COMMANDS)) {
    const fallback: ControlBinding = DEFAULT_GAME_CONTROLS[command];
    const binding: ControlBinding = overrides[command] ?? fallback;
    assertValidBinding(command, binding, fallback.kind);
    resolved[command] = Object.freeze({ ...binding });
  }
  return Object.freeze(resolved) as GameControls;
}

function assertValidBinding(
  command: GameCommand,
  binding: ControlBinding,
  expectedKind: ControlBinding["kind"],
): void {
  const valid =
    binding.kind === expectedKind &&
    binding.label.trim() !== "" &&
    (binding.kind === "keyboard"
      ? binding.code.trim() !== ""
      : Number.isSafeInteger(binding.button) && binding.button >= 0);
  if (!valid) {
    throw new RangeError(`Control binding for ${command} is invalid`);
  }
}

/** Maj correspond à ce que la liaison exige, enfoncée ou relâchée. */
export function shiftMatches(
  binding: KeyboardControlBinding,
  input: KeyboardInput,
): boolean {
  const shiftHeld =
    input.keysHeld.has("ShiftLeft") || input.keysHeld.has("ShiftRight");
  return shiftHeld === (binding.shift ?? false);
}
