import type { WeatherOverride, WeatherValues } from "@/shared/content/weather";
import type { BehaviorCardView } from "../../Cards/main";
import {
  MAX_OVERRIDE_DEGREES,
  MAX_OVERRIDE_WIND_STRENGTH,
  MIN_OVERRIDE_DEGREES,
  MIN_OVERRIDE_WIND_STRENGTH,
} from "../Types/DevUI.type";

export interface DevUISliderView {
  readonly value: number;
  /** Position du curseur, entre 0 et 1. */
  readonly normalized: number;
}

/**
 * Ce que le panneau de debug affiche pendant une frame. Tout y est dérivé
 * de l'état des features propriétaires : le panneau ne garde aucune copie
 * d'un réglage.
 */
export interface DevUIViewData {
  /** Faux : le panneau est replié sous son en-tête. */
  readonly open: boolean;
  /** Idem, pour la liste des behaviors. */
  readonly behaviorsOpen: boolean;
  /** Capacité des cartes behavior que le panneau donne. */
  readonly behaviorCapacity: number;
  /** Les cartes behavior du jeu : elles ne changent pas en cours de partie. */
  readonly behaviors: ReadonlyArray<BehaviorCardView>;
  readonly fps: number;
  readonly averageRenderTimeMs: number;
  readonly speed: DevUISliderView;
  readonly weatherOverrideEnabled: boolean;
  readonly windStrength: DevUISliderView;
  readonly degrees: DevUISliderView;
  readonly cardStaminaCostsDisabled: boolean;
  readonly reproductibilityMapEnabled: boolean;
  readonly teamColorsEnabled: boolean;
}

export interface DevUISources {
  readonly open: boolean;
  readonly behaviorsOpen: boolean;
  readonly behaviorCapacity: number;
  readonly behaviors: ReadonlyArray<BehaviorCardView>;
  readonly fps: number;
  readonly averageRenderTimeMs: number;
  readonly speed: {
    readonly stepsPerSecond: number;
    readonly minimum: number;
    readonly maximum: number;
  };
  readonly weather: WeatherValues;
  readonly weatherOverride: Readonly<WeatherOverride> | null;
  readonly cardStaminaCostsDisabled: boolean;
  readonly settings: {
    readonly reproductibilityMapEnabled: boolean;
    readonly teamColorsEnabled: boolean;
  };
}

export function presentDevUI(sources: DevUISources): DevUIViewData {
  const { speed, settings } = sources;
  const override = editableWeatherOverride(
    sources.weatherOverride,
    sources.weather,
  );
  const stepsPerSecond = clamp(
    speed.stepsPerSecond,
    speed.minimum,
    speed.maximum,
  );
  return Object.freeze({
    open: sources.open,
    behaviorsOpen: sources.behaviorsOpen,
    behaviorCapacity: sources.behaviorCapacity,
    behaviors: sources.behaviors,
    fps: sources.fps,
    averageRenderTimeMs: sources.averageRenderTimeMs,
    speed: {
      value: stepsPerSecond,
      normalized: normalize(stepsPerSecond, speed.minimum, speed.maximum),
    },
    weatherOverrideEnabled: override.enabled,
    windStrength: {
      value: override.windStrength,
      normalized: normalize(
        override.windStrength,
        MIN_OVERRIDE_WIND_STRENGTH,
        MAX_OVERRIDE_WIND_STRENGTH,
      ),
    },
    degrees: {
      value: override.degrees,
      normalized: normalize(
        override.degrees,
        MIN_OVERRIDE_DEGREES,
        MAX_OVERRIDE_DEGREES,
      ),
    },
    cardStaminaCostsDisabled: sources.cardStaminaCostsDisabled,
    reproductibilityMapEnabled: settings.reproductibilityMapEnabled,
    teamColorsEnabled: settings.teamColorsEnabled,
  });
}

/**
 * Override que les curseurs modifient : celui de Weather tant qu'il est
 * actif, sinon la météo du moment ramenée dans la plage des curseurs.
 * L'activer part ainsi toujours du temps qu'il fait.
 */
export function editableWeatherOverride(
  current: Readonly<WeatherOverride> | null,
  weather: WeatherValues,
): WeatherOverride {
  const source = current?.enabled ? current : weather;
  return {
    enabled: current?.enabled ?? false,
    windStrength: clamp(
      source.windStrength,
      MIN_OVERRIDE_WIND_STRENGTH,
      MAX_OVERRIDE_WIND_STRENGTH,
    ),
    degrees: clamp(source.degrees, MIN_OVERRIDE_DEGREES, MAX_OVERRIDE_DEGREES),
  };
}

export function denormalize(
  normalized: number,
  min: number,
  max: number,
): number {
  return min + clamp(normalized, 0, 1) * (max - min);
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function normalize(value: number, min: number, max: number): number {
  return max === min ? 0 : (value - min) / (max - min);
}
