import {
  resolveGameControls,
  type GameCommand,
  type GameControls,
  type GameControlsConfig,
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
    return left.code === right.code;
  }

  return (
    left.kind === "pointer" &&
    right.kind === "pointer" &&
    left.button === right.button
  );
}
