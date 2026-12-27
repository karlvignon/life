import type { DisplayPath } from "@/client/code/Core/Display/MapDisplay";

/**
 * Sommets d'un tracé de `MapDisplay`, tels que les lit l'attribut `points`
 * d'un polygone SVG.
 */
export function toSvgPoints(path: Readonly<DisplayPath>): string {
  const points: string[] = [];
  for (let index = 0; index + 1 < path.length; index += 2) {
    points.push(`${round(path[index]!)},${round(path[index + 1]!)}`);
  }
  return points.join(" ");
}

/** Trois décimales suffisent à l'écran et gardent le SVG court. */
function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
