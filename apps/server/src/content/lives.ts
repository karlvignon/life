/**
 * Identifiant d'une vie (`lifeId`) : `life:<rang>`, le rang de naissance de
 * la cellule dans la partie, à partir de 1. Le Schema ne transporte que le
 * rang ; chaque côté refait l'identifiant ici.
 */
const PREFIX = "life:";

export function lifeIdOf(sequence: number): string {
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new RangeError(`not a life sequence: ${sequence}`);
  }
  return `${PREFIX}${sequence}`;
}

/** Rang de naissance que porte cet identifiant. */
export function lifeSequenceOf(lifeId: string): number {
  const sequence = lifeId.startsWith(PREFIX)
    ? Number(lifeId.slice(PREFIX.length))
    : Number.NaN;
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new RangeError(`not a life id: ${lifeId}`);
  }
  return sequence;
}
