import type { CellOffset } from "@/shared/contracts/Grid";
import type { BehaviorInstance, EssenceDefinition } from "../../Plants/main";
import type { Pattern } from "../Factory/PatternFactory/Pattern.component";

export type PlaceableRotation = 0 | 90 | 180 | 270;

type Behaviors = ReadonlyArray<Readonly<BehaviorInstance>>;

/**
 * Case de la grille visée, avec l'essence de la cellule à y poser et les
 * comportements qu'elle seule porte, en plus de ceux de la carte.
 */
export interface PlaceableCell extends CellOffset {
  readonly essence: Readonly<EssenceDefinition>;
  readonly behaviors: Behaviors;
}

/** Motif orienté et positionné, prêt à devenir une commande de pose. */
export class Placeable {
  constructor(
    private readonly pattern: Pattern,
    private readonly x: number,
    private readonly y: number,
    private readonly behaviors: Behaviors = [],
    private readonly rotation: PlaceableRotation = 0,
  ) {}

  getPattern(): Pattern {
    return this.pattern;
  }

  getBehaviors(): Behaviors {
    return this.behaviors;
  }

  getOrigin(): CellOffset {
    return { x: this.x, y: this.y };
  }

  getRotation(): PlaceableRotation {
    return this.rotation;
  }

  getBounds(): { width: number; height: number } {
    const bounds = this.pattern.getBounds();

    return this.rotation === 90 || this.rotation === 270
      ? { width: bounds.height, height: bounds.width }
      : bounds;
  }

  getWorldCells(): PlaceableCell[] {
    const { width, height } = this.pattern.getBounds();

    return this.pattern.getCells().map((cell) => {
      const rotatedCell = rotateCell(cell, width, height, this.rotation);

      return {
        x: this.x + rotatedCell.x,
        y: this.y + rotatedCell.y,
        essence: cell.essence,
        behaviors: cell.behaviors,
      };
    });
  }

  withOrigin(x: number, y: number): Placeable {
    return new Placeable(this.pattern, x, y, this.behaviors, this.rotation);
  }

  withRotation(rotation: PlaceableRotation): Placeable {
    return new Placeable(
      this.pattern,
      this.x,
      this.y,
      this.behaviors,
      rotation,
    );
  }
}

function rotateCell(
  cell: CellOffset,
  width: number,
  height: number,
  rotation: PlaceableRotation,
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
