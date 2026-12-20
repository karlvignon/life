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

  getSnapshot(): GameControls {
    return this.controls;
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
  if (left.kind !== right.kind || left.label !== right.label) {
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
