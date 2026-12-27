import type { MapDisplay } from "../../Core/Display/MapDisplay";
import type { MapCamera } from "../Resources/MapCamera.resource";
import type { MapOrbit } from "../Resources/MapOrbit.resource";

/**
 * Géométrie de la caméra en orbite : de la trigonométrie seule, sans
 * renderer. Le sol est le repère de `MapDisplay` : `x` vers la droite de la
 * grille, `z` vers le bas de la grille (son `y`), `y` vers le haut.
 */

/** Inclinaison de la caméra au-dessus du sol, en radians : fixe. */
export const ORBIT_TILT = (52 * Math.PI) / 180;
/** Distance de la caméra au point visé à zoom 1, en cases. */
export const ORBIT_DISTANCE_CELLS = 26;
/** Zoom au lancement : assez loin pour situer son départ sur la carte. */
export const ORBIT_INITIAL_ZOOM = 0.6;
export const ORBIT_MIN_ZOOM = 0.25;
export const ORBIT_MAX_ZOOM = 3;
/** Facteur de zoom par cran de molette. */
export const ORBIT_WHEEL_ZOOM = 1.15;
/** Facteur de zoom par seconde de touche maintenue. */
export const ORBIT_KEY_ZOOM_RATE = 2;
/** Rotation par seconde de touche maintenue, en radians. */
export const ORBIT_ROTATE_SPEED = 1.8;
/** Rotation par pixel de glisser, en radians. */
export const ORBIT_DRAG_SENSITIVITY = 0.006;
/**
 * Déplacement du point visé par seconde de touche maintenue, en part de la
 * distance de la caméra : la carte défile à la même vitesse à l'écran quel
 * que soit le zoom.
 */
export const ORBIT_PAN_RATE = 0.9;
/** Temps que met la caméra à faire l'essentiel d'un glissement, en secondes. */
export const ORBIT_GLIDE_SECONDS = 0.16;
/** En deçà (en cases), le glissement est fini. */
export const ORBIT_GLIDE_EPSILON = 0.01;

export interface GroundPoint {
  readonly x: number;
  readonly z: number;
}

export interface OrbitPose {
  /** Point du sol que la caméra regarde. */
  readonly target: GroundPoint;
  /** Position de la caméra ; `y` est sa hauteur au-dessus du sol. */
  readonly position: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
  /** Distance de la caméra à `target`. */
  readonly distance: number;
}

/** Distance de la caméra au point visé, dans l'unité de `MapDisplay`. */
export function orbitDistance(zoom: number, display: MapDisplay): number {
  return (ORBIT_DISTANCE_CELLS * display.cellSize) / zoom;
}

/** Où est la caméra et ce qu'elle regarde, dans le repère du sol. */
export function orbitPose(
  camera: Readonly<MapCamera>,
  orbit: Readonly<MapOrbit>,
  display: MapDisplay,
): OrbitPose {
  const target = {
    x: camera.centerX * display.pitch.x,
    z: camera.centerY * display.pitch.y,
  };
  const distance = orbitDistance(camera.zoom, display);
  const ground = distance * Math.cos(ORBIT_TILT);
  return {
    target,
    distance,
    position: {
      x: target.x + Math.sin(orbit.yaw) * ground,
      y: distance * Math.sin(ORBIT_TILT),
      z: target.z + Math.cos(orbit.yaw) * ground,
    },
  };
}

/**
 * Directions du sol qui, vues par la caméra, vont vers le haut et vers la
 * droite de l'écran. De longueur 1.
 */
export function orbitScreenAxes(yaw: number): {
  readonly up: GroundPoint;
  readonly right: GroundPoint;
} {
  return {
    up: { x: -Math.sin(yaw), z: -Math.cos(yaw) },
    right: { x: Math.cos(yaw), z: -Math.sin(yaw) },
  };
}
