import type { Message } from "../I18n/Message";
import {
  resolveGameControls,
  shiftMatches,
  type GameCommand,
  type GameControls,
  type GameControlsConfig,
  type KeyboardGameCommand,
  type KeyboardInput,
} from "../Types/Controls.type";

/**
 * Commandes configurées pour la partie. `revision` change à chaque
 * modification effective : les systèmes comparent cette valeur au lieu de
 * s'abonner à un callback.
 */
export class Controls {
  private controls: GameControls;
  private currentRevision = 0;

  constructor(config: GameControlsConfig = {}) {
    this.controls = resolveGameControls(config);
  }

  get revision(): number {
    return this.currentRevision;
  }

  getBinding<Command extends GameCommand>(
    command: Command,
  ): GameControls[Command] {
    return this.controls[command];
  }

  /** La commande clavier est maintenue enfoncée pendant cette frame. */
  isHeld(command: KeyboardGameCommand, input: KeyboardInput): boolean {
    const binding = this.controls[command];
    return input.keysHeld.has(binding.code) && shiftMatches(binding, input);
  }

  /** Nombre d'appuis de la commande clavier depuis la frame précédente. */
  countPresses(command: KeyboardGameCommand, input: KeyboardInput): number {
    const binding = this.controls[command];
    if (!shiftMatches(binding, input)) return 0;
    return input.keysPressed.filter((code) => code === binding.code).length;
  }

  setBinding<Command extends GameCommand>(
    command: Command,
    binding: GameControls[Command],
  ): void {
    const currentBinding = this.controls[command];
    const nextControls = resolveGameControls({
      ...this.controls,
      [command]: binding,
    });

    if (bindingsAreEqual(currentBinding, nextControls[command])) {
      return;
    }

    this.controls = nextControls;
    this.currentRevision++;
  }
}

function bindingsAreEqual(
  left: GameControls[GameCommand],
  right: GameControls[GameCommand],
): boolean {
  if (left.kind !== right.kind || !messagesAreEqual(left.label, right.label)) {
    return false;
  }

  if (left.kind === "keyboard" && right.kind === "keyboard") {
    return (
      left.code === right.code &&
      (left.shift ?? false) === (right.shift ?? false)
    );
  }

  return (
    left.kind === "pointer" &&
    right.kind === "pointer" &&
    left.button === right.button
  );
}

/** Deux libellés désignent le même texte, valeurs de la phrase comprises. */
function messagesAreEqual(left: Message, right: Message): boolean {
  if ("text" in left) return "text" in right && left.text === right.text;
  if ("content" in left) {
    return (
      "content" in right &&
      left.content === right.content &&
      left.fallback === right.fallback
    );
  }
  if (!("key" in right) || left.key !== right.key) return false;

  const leftParams = left.params ?? {};
  const rightParams = right.params ?? {};
  const names = Object.keys(leftParams);
  return (
    names.length === Object.keys(rightParams).length &&
    names.every((name) => {
      const leftValue = leftParams[name];
      const rightValue = rightParams[name];
      if (rightValue === undefined) return false;
      return typeof leftValue === "object" && typeof rightValue === "object"
        ? messagesAreEqual(leftValue, rightValue)
        : leftValue === rightValue;
    })
  );
}
