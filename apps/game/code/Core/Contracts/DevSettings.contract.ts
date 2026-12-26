import { defineResource } from "../ECS/ComponentType";

/**
 * Réglages de débogage lus par les features.
 * Propriétaire et seul écrivain : DevTools (`dev-tools.ui-input`) ; sans DevTools,
 * ils gardent leur valeur de lancement.
 *
 * Ne restent ici que des drapeaux d'affichage : une règle de partie ou un
 * état de simulation appartient à sa feature (`CardRules`, `WeatherOverride`).
 */
export interface DevSettings {
  reproductibilityMapEnabled: boolean;
  seedRangeMapEnabled: boolean;
  teamColorsEnabled: boolean;
  chunkRenderDebugEnabled: boolean;
}

export function createDevSettings(
  overrides: Partial<DevSettings> = {},
): DevSettings {
  return {
    reproductibilityMapEnabled: false,
    seedRangeMapEnabled: false,
    teamColorsEnabled: false,
    chunkRenderDebugEnabled: false,
    ...overrides,
  };
}

export const DevSettingsResource =
  defineResource<DevSettings>("game.dev-settings");
