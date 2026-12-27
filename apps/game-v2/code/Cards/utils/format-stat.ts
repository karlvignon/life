/** Une statistique de carte : entière telle quelle, sinon à une décimale. */
export function formatStat(value: number): string {
  return Number.isInteger(value)
    ? value.toString()
    : value.toFixed(1).replace(/\.0$/, "");
}
