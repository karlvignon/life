import type { FixtureSetup } from "../matchLayout";

/** Les réglages d'un lobby : tout ce qu'un preset peut décider à sa place. */
export interface LobbyPresetSettings {
  readonly teamCount: number;
  readonly playersPerTeam: number;
  readonly gridWidth: number;
  readonly gridHeight: number;
  /** Forme des cases (`gridKindChoiceOf`) ; carrées quand il ne le dit pas. */
  readonly gridKind: number;
  readonly staminaRecoveryPerCycle: number;
  readonly sacredTreeCount: number;
  readonly sacredTreesToWin: number;
}

/**
 * Preset de lobby : une partie toute configurée, qu'on crée sans rien
 * régler. Il dit les réglages du lobby et ce que la partie pose au
 * lancement. Tous passent par cette interface : en ajouter un, c'est écrire
 * un module qui la remplit et l'inscrire dans `LOBBY_PRESETS`.
 */
export interface LobbyPreset {
  readonly id: string;
  /** Nom montré dans le formulaire de lobby. */
  readonly label: string;
  /**
   * Les réglages du lobby qu'il crée. Ceux qu'il ne dit pas prennent leur
   * défaut : rien de ce que le client demande d'autre n'est retenu.
   */
  readonly settings: Readonly<Partial<LobbyPresetSettings>>;
  /** Fixtures posées au lancement, et la fonction qui choisit leurs cases. */
  readonly fixtures: FixtureSetup;
}
