import type { CardDefinition } from "../Card.type";
import { cardPattern } from "../CardPattern";
import { cardPowerRulesTexts, CARD_POWERS } from "../CardPower";

/**
 * Cartes de loot : une par pouvoir du jeu, à usage unique. Ce sont des cartes
 * behavior : chacune donne son pouvoir à une cellule vivante d'une famille qui
 * l'accepte. Elles n'entrent dans aucun deck : elles se gagnent en ramassant
 * un pickup.
 *
 * Elles se déduisent des pouvoirs : en ajouter un ajoute sa carte.
 */
export const LOOT_CARDS: ReadonlyArray<CardDefinition> = Object.freeze(
  CARD_POWERS.map((power): CardDefinition => {
    const familyId = power.familyIds[0];
    if (familyId === undefined) {
      throw new RangeError(`power ${power.id} has no family to be a loot`);
    }
    return Object.freeze({
      id: `loot:${power.id}`,
      // Sa couleur et son rang en main ; toutes les familles du pouvoir sont
      // acceptées comme cible.
      familyId,
      // Une seule case, celle qu'elle vise : la carte se joue sur toute grille.
      patterns: Object.freeze({
        square: Object.freeze({
          ...cardPattern("x=1;y=1;cells=1"),
          annotations: Object.freeze([
            Object.freeze({
              x: 0,
              y: 0,
              label: power.glyph,
              powerIds: Object.freeze([power.id]),
            }),
          ]),
        }),
      }),
      label: power.label,
      rulesText: cardPowerRulesTexts(power.id),
      consumable: true,
      loot: true,
      graft: Object.freeze({ powerId: power.id }),
    });
  }),
);
