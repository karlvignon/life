import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import type { Stage } from "./RenderResources";

/** La nuit de l'interface (`--background`), pour que la scène s'y fonde. */
const NIGHT = new Color("#0c1618");
/** Lumière rasante et chaude : elle allonge les ombres des plantes. */
const SUN_COLOR = new Color("#ffdfb8");
const SUN_INTENSITY = 2.9;
/** Direction d'où vient le soleil, depuis le point éclairé (non normée). */
const SUN_OFFSET = { x: -0.72, y: 0.52, z: 0.46 } as const;
/** Lueur du ciel et rebond du sol : ce que le soleil ne touche pas. */
const SKY_COLOR = new Color("#c3dcea");
const GROUND_COLOR = new Color("#55665c");
const AMBIENT_INTENSITY = 2.1;
/** Exposition du rendu : la nuit reste lisible. */
const EXPOSURE = 1.15;
const SHADOW_MAP_SIZE = 2048;
/** Au-delà, l'écran ne gagne rien et la carte graphique paie. */
const MAX_PIXEL_RATIO = 2;
const FIELD_OF_VIEW = 36;

/**
 * La scène Three.js d'une partie : le renderer WebGL, la caméra et
 * l'éclairage. Les vues des features y ajoutent leurs objets ; la vue de Map
 * place la caméra. Elle appartient à `Game`, qui la détruit avec la partie.
 */
export class ThreeStage implements Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 400);
  private readonly renderer: WebGLRenderer;
  private readonly sun = new DirectionalLight(SUN_COLOR, SUN_INTENSITY);
  private readonly fog = new Fog(NIGHT, 30, 90);

  constructor(private readonly host: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setClearColor(NIGHT);
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = EXPOSURE;
    this.renderer.shadowMap.enabled = true;
    host.appendChild(this.renderer.domElement);

    this.scene.fog = this.fog;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(
      new HemisphereLight(SKY_COLOR, GROUND_COLOR, AMBIENT_INTENSITY),
      this.sun,
      this.sun.target,
    );
    this.lightAround(0, 0, 12);
    this.resize(host.clientWidth, host.clientHeight);
  }

  /** L'élément qui reçoit le dessin, pour qui veut le mesurer. */
  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  lightAround(
    x: number,
    z: number,
    radius: number,
    viewDistance = radius,
  ): void {
    const reach = radius * 3;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(
      x + SUN_OFFSET.x * reach,
      SUN_OFFSET.y * reach,
      z + SUN_OFFSET.z * reach,
    );
    const shadow = this.sun.shadow.camera;
    shadow.left = -radius;
    shadow.right = radius;
    shadow.top = radius;
    shadow.bottom = -radius;
    shadow.near = 0.1;
    shadow.far = reach * 2.5;
    shadow.updateProjectionMatrix();
    this.fog.near = viewDistance * 1.4;
    this.fog.far = viewDistance * 4;
  }

  resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO),
    );
    // Le CSS donne sa taille au canvas : Three ne règle que sa définition.
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  destroy(): void {
    this.renderer.dispose();
    // Un navigateur ne garde que quelques contextes WebGL : on rend celui-ci.
    this.renderer.forceContextLoss();
    this.host.removeChild(this.renderer.domElement);
  }
}
