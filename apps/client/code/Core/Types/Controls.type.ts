import { literal, message, type Message } from "../I18n/Message";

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
  rotateCameraLeft: "camera:rotate-left",
  rotateCameraRight: "camera:rotate-right",
  /** Tenu : glisser le pointeur fait tourner la caméra. */
  dragRotateCamera: "camera:drag-rotate",
  /** Sur une case : la caméra vient la regarder. */
  focusCamera: "camera:focus",
} as const;

export type GameCommand = (typeof GAME_COMMANDS)[keyof typeof GAME_COMMANDS];

export interface KeyboardControlBinding {
  readonly kind: "keyboard";
  /** Touche physique (KeyboardEvent.code). */
  readonly code: string;
  /** Exige Maj enfoncée ; sinon la commande exige Maj relâchée. */
  readonly shift?: boolean;
  /** Nom de la touche, tel que l'interface le montre au joueur. */
  readonly label: Message;
}

export interface PointerControlBinding {
  readonly kind: "pointer";
  readonly button: number;
  readonly label: Message;
}

export type ControlBinding = KeyboardControlBinding | PointerControlBinding;

function keyboard(
  code: string,
  label: Message,
  modifiers: { readonly shift?: boolean } = {},
): KeyboardControlBinding {
  return Object.freeze({ kind: "keyboard", code, ...modifiers, label });
}

function pointer(button: number, label: Message): PointerControlBinding {
  return Object.freeze({ kind: "pointer", button, label });
}

/** Une touche à presser avec Maj enfoncée. */
function withShift(key: string): Message {
  return message("core:controls.withShift", { key });
}

/**
 * Catalogue des entrées du jeu : seul endroit où une commande est associée à
 * une touche ou à un bouton. Les systèmes désignent une commande par son
 * identifiant `GAME_COMMANDS` et ne nomment jamais de touche eux-mêmes.
 */
export const DEFAULT_GAME_CONTROLS = Object.freeze({
  [GAME_COMMANDS.placeSelectedCard]: pointer(
    0,
    message("core:controls.leftClick"),
  ),
  [GAME_COMMANDS.rotatePlacementClockwise]: keyboard("KeyR", literal("R")),
  [GAME_COMMANDS.placeWaypoint]: pointer(
    2,
    message("core:controls.rightClick"),
  ),
  [GAME_COMMANDS.panCameraUp]: keyboard("ArrowUp", literal("↑")),
  [GAME_COMMANDS.panCameraDown]: keyboard("ArrowDown", literal("↓")),
  [GAME_COMMANDS.panCameraLeft]: keyboard("ArrowLeft", literal("←")),
  [GAME_COMMANDS.panCameraRight]: keyboard("ArrowRight", literal("→")),
  [GAME_COMMANDS.zoomCameraIn]: keyboard("ArrowUp", withShift("↑"), {
    shift: true,
  }),
  [GAME_COMMANDS.zoomCameraOut]: keyboard("ArrowDown", withShift("↓"), {
    shift: true,
  }),
  [GAME_COMMANDS.rotateCameraLeft]: keyboard("KeyQ", literal("Q")),
  [GAME_COMMANDS.rotateCameraRight]: keyboard("KeyE", literal("E")),
  [GAME_COMMANDS.dragRotateCamera]: pointer(
    1,
    message("core:controls.middleClick"),
  ),
  // Le même bouton que la pose : sans carte sélectionnée, il vise la caméra.
  [GAME_COMMANDS.focusCamera]: pointer(0, message("core:controls.leftClick")),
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
    hasLabel(binding.label) &&
    (binding.kind === "keyboard"
      ? binding.code.trim() !== ""
      : Number.isSafeInteger(binding.button) && binding.button >= 0);
  if (!valid) {
    throw new RangeError(`Control binding for ${command} is invalid`);
  }
}

/** Un libellé existe : une clé de phrase, ou un texte qui n'est pas vide. */
function hasLabel(label: Message): boolean {
  if ("text" in label) return label.text.trim() !== "";
  if ("content" in label) return label.fallback.trim() !== "";
  return label.key.trim() !== "";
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
