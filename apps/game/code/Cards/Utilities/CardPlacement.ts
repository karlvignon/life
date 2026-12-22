import type { CellOffset, CellRotation } from "@/shared/contracts/Grid";
import type { PlayerId } from "@/shared/contracts/Player";
import type { TeamId } from "@/shared/contracts/Team";
import type { PlacementRequest } from "../../Map/main";
import type { BehaviorInstance, EssenceDefinition } from "../../Plants/main";
import type { Card } from "../Definitions/Card";

/**
 * Case de la grille visée, avec l'essence de la cellule à y poser et les
 * comportements qu'elle seule porte, en plus de ceux de la carte.
 */
export interface PlacementPreviewCell extends CellOffset {
  readonly essence: Readonly<EssenceDefinition>;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
}

/**
 * Ce qu'une carte poserait sur une case visée, dans une orientation donnée.
 * L'aperçu affiché et la pose validée partent de cette même projection : ce
 * qui est montré est ce qui sera posé.
 */
export interface PlacementPreview {
  /** Case visée : coin haut-gauche du motif orienté. */
  readonly origin: CellOffset;
  readonly rotation: CellRotation;
  /** Emprise du motif, rotation appliquée. */
  readonly bounds: Readonly<{ width: number; height: number }>;
  readonly cells: ReadonlyArray<PlacementPreviewCell>;
  /** Comportements de la carte, portés par chaque cellule posée. */
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
}

export const CELL_ROTATIONS: ReadonlyArray<CellRotation> = [0, 90, 180, 270];

/** Motif de la carte, orienté puis posé sur la case visée. */
export function projectCard(
  card: Card,
  origin: CellOffset,
  rotation: CellRotation,
): PlacementPreview {
  const { width, height } = card.pattern.getBounds();
  const quarterTurned = rotation === 90 || rotation === 270;
  return {
    origin: { x: origin.x, y: origin.y },
    rotation,
    bounds: quarterTurned
      ? { width: height, height: width }
      : { width, height },
    cells: card.pattern.getCells().map((cell) => {
      const rotated = rotateCell(cell, width, height, rotation);
      return {
        x: origin.x + rotated.x,
        y: origin.y + rotated.y,
        essence: cell.essence,
        behaviors: cell.behaviors,
      };
    }),
    behaviors: card.behaviors,
  };
}

/**
 * Demande de pose de cette projection pour un joueur. Le gabarit porte
 * l'essence de la première case et les comportements de la carte ; une case
 * d'une autre essence, ou avec ses propres comportements, les précise pour
 * elle seule.
 */
export function toPlacementRequest(
  { cells, rotation, behaviors }: PlacementPreview,
  owner: Readonly<{ playerId: PlayerId; teamId: TeamId }>,
): PlacementRequest {
  const template = cells[0]!.essence;
  return {
    rules: "seeding",
    cells: cells.map(({ x, y, essence, behaviors: own }) => ({
      x,
      y,
      ...(essence.id !== template.id && cellState(essence)),
      ...(own.length > 0 && { behaviors: own }),
    })),
    template: {
      ...cellState(template),
      playerId: owner.playerId,
      teamId: owner.teamId,
      rotationDegrees: rotation,
      behaviors,
    },
  };
}

function cellState(essence: Readonly<EssenceDefinition>) {
  return {
    essenceId: essence.id,
    life: essence.initialState.life,
    maximumLife: essence.initialState.maximumLife,
    reproductionPoints: essence.initialState.reproductionPoints,
  };
}

/** Case d'un motif de `width` × `height` après rotation horaire. */
function rotateCell(
  cell: CellOffset,
  width: number,
  height: number,
  rotation: CellRotation,
): CellOffset {
  switch (rotation) {
    case 90:
      return { x: height - 1 - cell.y, y: cell.x };
    case 180:
      return { x: width - 1 - cell.x, y: height - 1 - cell.y };
    case 270:
      return { x: cell.y, y: width - 1 - cell.x };
    default:
      return cell;
  }
}
