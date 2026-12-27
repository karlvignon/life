/**
 * Le score de reproductibilité d'une cellule tel qu'on l'écrit sur la carte :
 * entier tel quel, sinon deux décimales au plus, sans zéro final.
 */
export function formatReproductibilityScore(score: number): string {
  return Number.isInteger(score)
    ? score.toString()
    : Number(score.toFixed(2)).toString();
}
