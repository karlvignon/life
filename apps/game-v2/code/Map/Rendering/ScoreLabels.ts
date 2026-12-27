import {
  DataTexture,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  NearestFilter,
  PlaneGeometry,
  RedFormat,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  type Object3D,
} from "three";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import type { ReproductibilityMapSnapshot } from "@/client/code/Map/Types/Render.type";
import { formatReproductibilityScore } from "@/client/code/Map/Utilities/ReproductibilityScore";
import {
  SCORE_GLYPH_HEIGHT,
  SCORE_GLYPH_WIDTH,
  scoreLabelAltitude,
  scoreLabelScale,
} from "./CellShape";
import { createGlyphPixels, GLYPH_COUNT, glyphIndexOf } from "./GlyphAtlas";
import { SCORE_LABEL_BACKGROUND_OPACITY } from "./MapPalette";

const VERTEX_SHADER = /* glsl */ `
  attribute vec3 anchor;
  // x : rang du caractère dans l'atlas ; y : sa place dans l'étiquette, en
  // largeurs de caractère depuis son centre ; z : échelle de l'étiquette.
  attribute vec3 glyph;
  uniform vec2 size;
  uniform float glyphCount;
  varying vec2 vUv;

  void main() {
    vUv = vec2((glyph.x + uv.x) / glyphCount, uv.y);
    // L'étiquette fait face à la caméra : son centre est placé dans la
    // scène, ses caractères sont écartés dans le plan de l'écran.
    vec4 center = modelViewMatrix * vec4(anchor, 1.0);
    center.xy += vec2(position.x + glyph.y, position.y) * size * glyph.z;
    gl_Position = projectionMatrix * center;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D atlas;
  uniform float backgroundOpacity;
  varying vec2 vUv;

  void main() {
    // Encre blanche sur un fond sombre, pour se lire sur toute plante.
    float ink = texture2D(atlas, vUv).r;
    gl_FragColor = vec4(vec3(ink), mix(backgroundOpacity, 1.0, ink));
  }
`;

const INITIAL_CAPACITY = 256;

/**
 * Overlay de diagnostic : le score de reproductibilité de chaque plante,
 * écrit sur elle, face à la caméra et par-dessus la scène. Un quadrilatère
 * par caractère, tous dans un seul maillage instancié ; chaque instantané
 * les réécrit tous.
 */
export class ScoreLabels {
  readonly object: Object3D;
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly atlas: DataTexture;
  private anchors!: InstancedBufferAttribute;
  private glyphs!: InstancedBufferAttribute;
  private capacity = 0;

  constructor(private readonly display: MapDisplay) {
    const pixels = createGlyphPixels();
    this.atlas = new DataTexture(
      pixels.data,
      pixels.width,
      pixels.height,
      RedFormat,
      UnsignedByteType,
    );
    // Des points nets de près ; de loin, ils se fondent au lieu de scintiller.
    this.atlas.magFilter = NearestFilter;
    this.atlas.minFilter = LinearFilter;
    this.atlas.needsUpdate = true;
    const { cellSize } = display;
    const material = new ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        atlas: { value: this.atlas },
        glyphCount: { value: GLYPH_COUNT },
        backgroundOpacity: { value: SCORE_LABEL_BACKGROUND_OPACITY },
        size: {
          value: new Vector2(
            SCORE_GLYPH_WIDTH * cellSize,
            SCORE_GLYPH_HEIGHT * cellSize,
          ),
        },
      },
      transparent: true,
      // Un diagnostic se lit toujours : rien de la scène ne le cache.
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.mesh = new Mesh(new InstancedBufferGeometry(), material);
    this.allocate(INITIAL_CAPACITY);
    // Les étiquettes sont partout sur la carte, et placées par le shader.
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
    this.object = this.mesh;
  }

  /** Nombre de caractères dessinés. */
  get glyphCount(): number {
    return this.mesh.geometry.instanceCount;
  }

  /** Écrit le score de chaque plante de l'instantané, et seulement ceux-là. */
  sync(snapshot: ReproductibilityMapSnapshot): void {
    const labels = snapshot.livingCells.map((cell) => ({
      cell,
      text: formatReproductibilityScore(cell.score),
    }));
    const count = labels.reduce((sum, { text }) => sum + text.length, 0);
    if (count > this.capacity) {
      this.allocate(Math.max(count, this.capacity * 2));
    }
    const altitude = scoreLabelAltitude(this.display.cellSize);
    let slot = 0;
    for (const { cell, text } of labels) {
      const center = this.display.cellCenter(cell.x, cell.y);
      const scale = scoreLabelScale(text.length);
      for (let place = 0; place < text.length; place += 1) {
        this.anchors.setXYZ(slot, center.x, altitude, center.y);
        this.glyphs.setXYZ(
          slot,
          glyphIndexOf(text[place]!),
          place - (text.length - 1) / 2,
          scale,
        );
        slot += 1;
      }
    }
    this.anchors.needsUpdate = true;
    this.glyphs.needsUpdate = true;
    this.mesh.geometry.instanceCount = count;
    this.mesh.visible = count > 0;
  }

  clear(): void {
    this.mesh.geometry.instanceCount = 0;
    this.mesh.visible = false;
  }

  destroy(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.atlas.dispose();
  }

  /** Une géométrie neuve à cette capacité ; l'ancienne est rendue. */
  private allocate(capacity: number): void {
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(quad.getIndex());
    geometry.setAttribute("position", quad.getAttribute("position"));
    geometry.setAttribute("uv", quad.getAttribute("uv"));
    this.anchors = new InstancedBufferAttribute(
      new Float32Array(capacity * 3),
      3,
    );
    this.glyphs = new InstancedBufferAttribute(
      new Float32Array(capacity * 3),
      3,
    );
    geometry.setAttribute("anchor", this.anchors);
    geometry.setAttribute("glyph", this.glyphs);
    geometry.instanceCount = 0;
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    this.capacity = capacity;
  }
}
