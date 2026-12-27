import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type Object3D,
} from "three";
import type { MapDisplay } from "@/client/code/Core/Display/MapDisplay";
import type { PickupsSnapshot } from "@/client/code/Loots/main";
import { PICKUP_KINDS, type PickupKind } from "@/shared/content/loots";

/** Couleur de chaque type de pickup. */
export const PICKUP_COLORS: Readonly<Record<PickupKind, number>> = {
  stepOn: 0xf5a00a,
  surround: 0x1f8fff,
};

// Tailles, en parts de la taille d'une case.
const SPHERE_RADIUS = 0.2;
const HALO_RADIUS = 0.31;
const RING_RADIUS = 0.38;
const RING_TUBE = 0.03;
/** Hauteur moyenne du centre de la sphère, et amplitude de son flottement. */
const FLOAT_HEIGHT = 0.55;
const FLOAT_AMPLITUDE = 0.07;
const FLOAT_PERIOD_MS = 2600;
/** Part de sa couleur que la sphère émet : elle luit même dans l'ombre. */
const GLOW = 0.45;
/** Part de sa couleur que la sphère renvoie de la lumière de la scène. */
const LIT_SHARE = 0.5;
const HALO_OPACITY = 0.3;

interface PickupMaterials {
  readonly sphere: MeshStandardMaterial;
  readonly halo: MeshBasicMaterial;
}

/**
 * Les pickups de la carte : une sphère qui luit et flotte au-dessus de sa
 * case. Celui qu'il faut encercler a en plus un anneau posé sur la case.
 *
 * Ils sont peu nombreux : un objet chacun, formes et matières partagées.
 */
export class PickupsRenderer {
  readonly object: Object3D;
  private readonly group = new Group();
  private readonly sphere: SphereGeometry;
  private readonly halo: SphereGeometry;
  private readonly ring: TorusGeometry;
  private readonly materials: Readonly<Record<PickupKind, PickupMaterials>>;
  /** Ce qui flotte : la sphère et son halo, un groupe par pickup. */
  private floating: ReadonlyArray<{
    readonly body: Object3D;
    readonly phase: number;
  }> = [];
  private elapsedMs = 0;

  constructor(private readonly display: MapDisplay) {
    const { cellSize } = display;
    this.sphere = new SphereGeometry(cellSize * SPHERE_RADIUS, 24, 16);
    this.halo = new SphereGeometry(cellSize * HALO_RADIUS, 24, 16);
    this.ring = new TorusGeometry(
      cellSize * RING_RADIUS,
      cellSize * RING_TUBE,
      8,
      40,
    );
    this.materials = Object.fromEntries(
      PICKUP_KINDS.map((kind) => [kind, pickupMaterials(PICKUP_COLORS[kind])]),
    ) as Record<PickupKind, PickupMaterials>;
    this.object = this.group;
  }

  sync({ pickups }: PickupsSnapshot): void {
    this.group.clear();
    this.floating = pickups.map(({ x, y, kind }) => {
      const { sphere, halo } = this.materials[kind];
      const core = new Mesh(this.sphere, sphere);
      core.castShadow = true;
      const body = new Group();
      body.add(core, new Mesh(this.halo, halo));
      const pickup = new Group();
      const center = this.display.cellCenter(x, y);
      pickup.position.set(center.x, 0, center.y);
      pickup.add(body);
      if (kind === "surround") {
        const ring = new Mesh(this.ring, sphere);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = this.display.cellSize * RING_TUBE;
        pickup.add(ring);
      }
      this.group.add(pickup);
      // Décalés d'une case à l'autre : ils ne flottent pas en cadence.
      return { body, phase: x * 1.7 + y * 2.3 };
    });
    this.float();
  }

  /** Avance le flottement du temps d'une frame. */
  advance(milliseconds: number): void {
    this.elapsedMs = (this.elapsedMs + milliseconds) % FLOAT_PERIOD_MS;
    this.float();
  }

  destroy(): void {
    this.group.clear();
    this.sphere.dispose();
    this.halo.dispose();
    this.ring.dispose();
    for (const { sphere, halo } of Object.values(this.materials)) {
      sphere.dispose();
      halo.dispose();
    }
  }

  private float(): void {
    const { cellSize } = this.display;
    const turn = (this.elapsedMs / FLOAT_PERIOD_MS) * Math.PI * 2;
    for (const { body, phase } of this.floating) {
      body.position.y =
        cellSize * (FLOAT_HEIGHT + FLOAT_AMPLITUDE * Math.sin(turn + phase));
    }
  }
}

function pickupMaterials(color: number): PickupMaterials {
  const sphere = new MeshStandardMaterial({
    // Assombrie : éclairée en plus de luire, elle virerait au blanc.
    color: new Color(color).multiplyScalar(LIT_SHARE),
    emissive: color,
    emissiveIntensity: GLOW,
    roughness: 0.35,
    metalness: 0,
  });
  const halo = new MeshBasicMaterial({
    color,
    transparent: true,
    opacity: HALO_OPACITY,
    depthWrite: false,
  });
  return { sphere, halo };
}
