import { contentMessage, type Message } from "./Message";

/**
 * Les clés des textes de contenu que plusieurs features nomment. Une clé de
 * contenu écrite à deux endroits finit par diverger : elle est écrite ici.
 * Chacune a pour repli le texte que le contenu de `apps/shared` donne.
 */

/** Le nom d'une équipe. */
export function teamLabelMessage(teamId: string, label: string): Message {
  return contentMessage(`teams.${teamId}.label`, label);
}

/** Le nom d'une essence. */
export function essenceNameMessage(essenceId: string, name: string): Message {
  return contentMessage(`essences.${essenceId}.name`, name);
}

/** Le nom d'une famille de plantes. */
export function familyLabelMessage(familyId: string, label: string): Message {
  return contentMessage(`families.${familyId}.label`, label);
}

/** Le nom d'une carte du jeu. Une carte créée garde le nom de son joueur. */
export function cardLabelMessage(cardId: string, label: string): Message {
  return contentMessage(`cards.${cardId}.label`, label);
}
