export interface CellOffset {
  readonly x: number;
  readonly y: number;
}

export interface GridBounds {
  readonly width: number;
  readonly height: number;
}

/** Packed row-major cell index: y * width + x. */
export type CellIndex = number;

export type CellRotation = 0 | 90 | 180 | 270;

export function packIndex(x: number, y: number, width: number): CellIndex {
  return y * width + x;
}

export function unpackIndex(index: CellIndex, width: number): CellOffset {
  return { x: index % width, y: Math.floor(index / width) };
}

export function isInBounds(x: number, y: number, bounds: GridBounds): boolean {
  return x >= 0 && x < bounds.width && y >= 0 && y < bounds.height;
}

const MOORE_OFFSETS = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
] as const;

export function forEachMooreNeighborIndex(
  index: CellIndex,
  bounds: GridBounds,
  visitor: (neighborIndex: CellIndex) => void,
): void {
  const { x, y } = unpackIndex(index, bounds.width);
  for (const [dx, dy] of MOORE_OFFSETS) {
    const neighborX = x + dx;
    const neighborY = y + dy;
    if (isInBounds(neighborX, neighborY, bounds)) {
      visitor(packIndex(neighborX, neighborY, bounds.width));
    }
  }
}

export function countMooreNeighborsInSet(
  index: CellIndex,
  alive: ReadonlySet<CellIndex>,
  bounds: GridBounds,
): number {
  let count = 0;
  forEachMooreNeighborIndex(index, bounds, (neighbor) => {
    if (alive.has(neighbor)) count++;
  });
  return count;
}

/** Décalage après rotation horaire de `degrees` (multiple de 90). */
export function rotateOffset(
  offset: Readonly<CellOffset>,
  degrees: number,
): CellOffset {
  switch (((degrees % 360) + 360) % 360) {
    case 90:
      return { x: -offset.y, y: offset.x };
    case 180:
      return { x: -offset.x, y: -offset.y };
    case 270:
      return { x: offset.y, y: -offset.x };
    default:
      return { x: offset.x, y: offset.y };
  }
}
