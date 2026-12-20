import type { CellOffset } from "@/shared/contracts/Grid";
import type { BehaviorInstance, EssenceDefinition } from "../../Plants/main";
import { Pattern } from "../Factory/PatternFactory/Pattern.component";

export type PlaceableRotation = 0 | 90 | 180 | 270;

type Essence = Readonly<EssenceDefinition>;
type Behaviors = ReadonlyArray<Readonly<BehaviorInstance>>;

/** Motif orienté et positionné, prêt à devenir une commande de pose. */
export class Placeable {
  constructor(
    private readonly pattern: Pattern,
    private readonly essence: Essence,
    private readonly x: number,
    private readonly y: number,
    private readonly behaviors: Behaviors = [],
    private readonly rotation: PlaceableRotation = 0,
  ) {}

  getPattern(): Pattern {
    return this.pattern;
  }

  getEssence(): Essence {
    return this.essence;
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

  getWorldCells(): CellOffset[] {
    const { width, height } = this.pattern.getBounds();

    return this.pattern.getCells().map((cell) => {
      const rotatedCell = rotateCell(cell, width, height, this.rotation);

      return {
        x: this.x + rotatedCell.x,
        y: this.y + rotatedCell.y,
      };
    });
  }

  withOrigin(x: number, y: number): Placeable {
    return new Placeable(
      this.pattern,
      this.essence,
      x,
      y,
      this.behaviors,
      this.rotation,
    );
  }

  withRotation(rotation: PlaceableRotation): Placeable {
    return new Placeable(
      this.pattern,
      this.essence,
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
