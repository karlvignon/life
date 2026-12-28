import {
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  type Object3D,
} from "three";
import { LIFE_BAR_HEIGHT, LIFE_BAR_WIDTH } from "./CellShape";
import { LIFE_BAR_TRACK_COLOR } from "./MapPalette";

const VERTEX_SHADER = /* glsl */ `
  attribute vec3 anchor;
  attribute float ratio;
  attribute vec3 tint;
  uniform vec2 size;
  varying vec2 vUv;
  varying float vRatio;
  varying vec3 vTint;

  void main() {
    vUv = uv;
    vRatio = ratio;
    vTint = tint;
    // La barre fait face à la caméra : son centre est placé dans la scène,
    // ses coins sont écartés dans le plan de l'écran.
    vec4 center = modelViewMatrix * vec4(anchor, 1.0);
    center.xy += position.xy * size;
    gl_Position = projectionMatrix * center;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 track;
  varying vec2 vUv;
  varying float vRatio;
  varying vec3 vTint;

  void main() {
    // Un liseré sombre autour de la jauge, pour qu'elle se lise sur tout fond.
    vec2 inner = (vUv - vec2(0.03, 0.2)) / vec2(0.94, 0.6);
    bool inside = inner.x >= 0.0 && inner.x <= 1.0 && inner.y >= 0.0 && inner.y <= 1.0;
    vec3 color = inside && inner.x <= vRatio ? vTint : track;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * Les barres de vie des plantes : un quadrilatère par plante, face à la
 * caméra, rempli à hauteur de la vie restante dans la couleur donnée. Tout
 * est dans un seul maillage instancié ; l'orientation se fait dans le shader,
 * sans recalcul par frame.
 */
export class LifeBars {
  readonly object: Object3D;
  private readonly geometry = new InstancedBufferGeometry();
  private readonly anchors: InstancedBufferAttribute;
  private readonly ratios: InstancedBufferAttribute;
  private readonly tints: InstancedBufferAttribute;
  private readonly material: ShaderMaterial;
  private readonly color = new Color();

  constructor(capacity: number, cellSize: number) {
    const quad = new PlaneGeometry(1, 1);
    this.geometry.setIndex(quad.getIndex());
    this.geometry.setAttribute("position", quad.getAttribute("position"));
    this.geometry.setAttribute("uv", quad.getAttribute("uv"));
    this.anchors = new InstancedBufferAttribute(
      new Float32Array(capacity * 3),
      3,
    );
    this.ratios = new InstancedBufferAttribute(new Float32Array(capacity), 1);
    this.tints = new InstancedBufferAttribute(
      new Float32Array(capacity * 3),
      3,
    );
    this.geometry.setAttribute("anchor", this.anchors);
    this.geometry.setAttribute("ratio", this.ratios);
    this.geometry.setAttribute("tint", this.tints);
    this.geometry.instanceCount = 0;
    this.material = new ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        size: {
          value: new Vector2(
            LIFE_BAR_WIDTH * cellSize,
            LIFE_BAR_HEIGHT * cellSize,
          ),
        },
        track: { value: new Color(LIFE_BAR_TRACK_COLOR) },
      },
      toneMapped: false,
    });
    const mesh = new Mesh(this.geometry, this.material);
    // Les barres sont partout sur la carte, et placées par le shader.
    mesh.frustumCulled = false;
    this.object = mesh;
  }

  /** Nombre de barres dessinées : les `count` premiers emplacements. */
  set count(count: number) {
    this.geometry.instanceCount = count;
  }

  /** Écrit la barre de cet emplacement. */
  write(
    slot: number,
    position: Readonly<{ x: number; y: number; z: number }>,
    lifeRatio: number,
    color: number,
  ): void {
    this.anchors.setXYZ(slot, position.x, position.y, position.z);
    this.ratios.setX(slot, lifeRatio);
    this.color.setHex(color);
    this.tints.setXYZ(slot, this.color.r, this.color.g, this.color.b);
    this.touch();
  }

  /** Met la barre de cet emplacement à cette hauteur. */
  setAltitude(slot: number, altitude: number): void {
    this.anchors.setY(slot, altitude);
    this.anchors.needsUpdate = true;
  }

  /** Recopie la barre d'un emplacement dans un autre. */
  copy(from: number, to: number): void {
    this.anchors.setXYZ(
      to,
      this.anchors.getX(from),
      this.anchors.getY(from),
      this.anchors.getZ(from),
    );
    this.ratios.setX(to, this.ratios.getX(from));
    this.tints.setXYZ(
      to,
      this.tints.getX(from),
      this.tints.getY(from),
      this.tints.getZ(from),
    );
    this.touch();
  }

  destroy(): void {
    this.geometry.dispose();
    this.material.dispose();
  }

  private touch(): void {
    this.anchors.needsUpdate = true;
    this.ratios.needsUpdate = true;
    this.tints.needsUpdate = true;
  }
}
