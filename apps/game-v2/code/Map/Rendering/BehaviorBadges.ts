import {
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Object3D,
  type Texture,
} from "three";
import type { BehaviorDisplay } from "@/shared/content/behaviorDisplay";
import { BEHAVIOR_ICON_COUNT, behaviorIconIndexOf } from "./BehaviorIconAtlas";
import {
  BEHAVIOR_BADGE_RISE,
  BEHAVIOR_BADGE_SIZE,
  behaviorBadgePlaces,
  behaviorBadgeScale,
  MAXIMUM_BEHAVIOR_BADGES,
} from "./CellShape";
import { InstanceSlots } from "./InstanceSlots";
import { BEHAVIOR_BADGE_INK_COLOR, LIFE_BAR_TRACK_COLOR } from "./MapPalette";

const VERTEX_SHADER = /* glsl */ `
  attribute vec3 anchor;
  // x : rang de l'icône dans l'atlas ; y : place du centre dans la ligne ;
  // z : diamètre. Les deux derniers dans l'unité de la scène.
  attribute vec3 badge;
  attribute vec3 tint;
  uniform float rise;
  varying vec2 vUv;
  varying float vIcon;
  varying vec3 vTint;

  void main() {
    vUv = uv;
    vIcon = badge.x;
    vTint = tint;
    // L'ancre est celle de la barre de vie. La ligne s'en écarte dans le plan
    // de l'écran : elle reste au-dessus de la barre sous tous les angles.
    vec4 center = modelViewMatrix * vec4(anchor, 1.0);
    center.xy += vec2(badge.y, rise) + position.xy * badge.z;
    gl_Position = projectionMatrix * center;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D atlas;
  uniform bool hasAtlas;
  uniform float iconCount;
  uniform vec3 ink;
  uniform vec3 rim;
  varying vec2 vUv;
  varying float vIcon;
  varying vec3 vTint;

  void main() {
    float radius = distance(vUv, vec2(0.5)) * 2.0;
    // Un bord lissé sur un pixel, rendu par l'anticrénelage de la scène.
    float disc = 1.0 - smoothstep(1.0 - fwidth(radius), 1.0, radius);
    if (disc <= 0.0) discard;
    vec3 color = mix(vTint, rim, step(0.88, radius));
    // L'icône occupe le cœur du disque ; ses bords sont vides, on peut donc
    // la lire partout sans déborder sur sa voisine de l'atlas.
    vec2 icon = clamp((vUv - 0.5) / 0.68 + 0.5, 0.0, 1.0);
    float drawn = texture2D(atlas, vec2((vIcon + icon.x) / iconCount, icon.y)).a;
    if (hasAtlas) color = mix(color, ink, drawn);
    gl_FragColor = vec4(color, disc);
    #include <colorspace_fragment>
  }
`;

const INITIAL_CAPACITY = 256;
/** Nombres par instance de chaque attribut : ils en ont tous trois. */
const ITEM_SIZE = 3;

/**
 * Les comportements d'une plante, au-dessus de sa barre de vie : une pastille
 * par comportement, à sa couleur et avec son icône, face à la caméra. Toutes
 * sont dans un seul maillage instancié, qui grandit au besoin. Une plante est
 * désignée par l'index de sa case.
 */
export class BehaviorBadges {
  readonly object: Object3D;
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly slots = new InstanceSlots();
  private readonly color = new Color();
  private attributes: ReadonlyArray<InstancedBufferAttribute> = [];
  private capacity = 0;
  private atlas: Texture | null = null;
  private destroyed = false;

  constructor(private readonly cellSize: number) {
    const material = new ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        atlas: { value: null },
        hasAtlas: { value: false },
        iconCount: { value: BEHAVIOR_ICON_COUNT },
        rise: { value: BEHAVIOR_BADGE_RISE * cellSize },
        ink: { value: new Color(BEHAVIOR_BADGE_INK_COLOR) },
        rim: { value: new Color(LIFE_BAR_TRACK_COLOR) },
      },
      alphaToCoverage: true,
      toneMapped: false,
    });
    this.mesh = new Mesh(new InstancedBufferGeometry(), material);
    this.allocate(INITIAL_CAPACITY);
    // Les pastilles sont partout sur la carte, et placées par le shader.
    this.mesh.frustumCulled = false;
    this.object = this.mesh;
  }

  /** Nombre de pastilles dessinées. */
  get count(): number {
    return this.slots.count;
  }

  /**
   * Donne leurs icônes aux pastilles, qui en prennent possession. Avant, ou
   * si elles n'arrivent jamais, les pastilles ne montrent que leur couleur.
   */
  setAtlas(atlas: Texture): void {
    if (this.destroyed) {
      atlas.dispose();
      return;
    }
    this.atlas?.dispose();
    this.atlas = atlas;
    this.mesh.material.uniforms.atlas!.value = atlas;
    this.mesh.material.uniforms.hasAtlas!.value = true;
  }

  /** Écrit les pastilles de cette plante, `anchor` étant sa barre de vie. */
  write(
    cellIndex: number,
    anchor: Readonly<{ x: number; y: number; z: number }>,
    displays: ReadonlyArray<BehaviorDisplay>,
  ): void {
    const shown = displays.slice(0, MAXIMUM_BEHAVIOR_BADGES);
    this.releaseFrom(cellIndex, shown.length);
    const places = behaviorBadgePlaces(shown.length);
    const size = BEHAVIOR_BADGE_SIZE * behaviorBadgeScale(shown.length);
    shown.forEach(({ icon, color }, rank) => {
      const slot = this.slots.acquire(keyOf(cellIndex, rank));
      if (slot >= this.capacity) this.allocate(this.capacity * 2);
      const [anchors, badges, tints] = this.attributes;
      anchors!.setXYZ(slot, anchor.x, anchor.y, anchor.z);
      badges!.setXYZ(
        slot,
        behaviorIconIndexOf(icon),
        places[rank]! * this.cellSize,
        size * this.cellSize,
      );
      this.color.setHex(color);
      tints!.setXYZ(slot, this.color.r, this.color.g, this.color.b);
    });
    if (shown.length > 0) this.touch();
  }

  /** Met les pastilles de cette plante à la hauteur de sa barre de vie. */
  setAltitude(cellIndex: number, altitude: number): void {
    const anchors = this.attributes[0]!;
    for (let rank = 0; rank < MAXIMUM_BEHAVIOR_BADGES; rank += 1) {
      const slot = this.slots.slotOf(keyOf(cellIndex, rank));
      if (slot === undefined) return;
      anchors.setY(slot, altitude);
      anchors.needsUpdate = true;
    }
  }

  /** Retire les pastilles de cette plante. */
  release(cellIndex: number): void {
    this.releaseFrom(cellIndex, 0);
  }

  clear(): void {
    this.slots.clear();
    this.touch();
  }

  destroy(): void {
    this.destroyed = true;
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.atlas?.dispose();
  }

  /** Retire les pastilles de cette plante à partir de ce rang. */
  private releaseFrom(cellIndex: number, firstRank: number): void {
    for (let rank = firstRank; rank < MAXIMUM_BEHAVIOR_BADGES; rank += 1) {
      const move = this.slots.release(keyOf(cellIndex, rank));
      if (!move) continue;
      if (move.movedFrom !== null) {
        for (const attribute of this.attributes) {
          attribute.copyAt(move.freed, attribute, move.movedFrom);
        }
      }
      this.touch();
    }
  }

  private touch(): void {
    this.mesh.geometry.instanceCount = this.slots.count;
    for (const attribute of this.attributes) attribute.needsUpdate = true;
  }

  /** Une géométrie neuve à cette capacité, avec les pastilles déjà écrites. */
  private allocate(capacity: number): void {
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(quad.getIndex());
    geometry.setAttribute("position", quad.getAttribute("position"));
    geometry.setAttribute("uv", quad.getAttribute("uv"));
    this.attributes = ["anchor", "badge", "tint"].map((name, rank) => {
      const values = new Float32Array(capacity * ITEM_SIZE);
      const previous = this.attributes[rank];
      if (previous) values.set(previous.array);
      const attribute = new InstancedBufferAttribute(values, ITEM_SIZE);
      geometry.setAttribute(name, attribute);
      return attribute;
    });
    geometry.instanceCount = this.slots.count;
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    this.capacity = capacity;
  }
}

/** Chaque plante a autant de clés qu'elle peut montrer de pastilles. */
function keyOf(cellIndex: number, rank: number): number {
  return cellIndex * MAXIMUM_BEHAVIOR_BADGES + rank;
}
