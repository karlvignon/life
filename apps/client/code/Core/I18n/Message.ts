import type { MessageKey } from "./locales";

/**
 * Un texte que le client affiche, avant traduction. Le code sans affichage
 * ne produit jamais de phrase : il dit laquelle, et chaque affichage la
 * traduit (`translate`, dans `translate.ts`).
 */
export type Message = KeyedMessage | ContentMessage | LiteralMessage;

/** Ce qu'une phrase reçoit : un nombre, un nom, ou un autre texte à traduire. */
export type MessageParams = Readonly<Record<string, string | number | Message>>;

/** Une phrase du client, désignée par sa clé (`locales/`). */
export interface KeyedMessage {
  readonly key: MessageKey;
  readonly params?: MessageParams;
}

/**
 * Un texte du contenu de jeu (`apps/shared/content`) : nom d'une carte, d'une
 * essence, d'un réglage. Sa clé se déduit de son identifiant, sous l'espace
 * `content` ; sans traduction, c'est le texte du contenu qui s'affiche.
 */
export interface ContentMessage {
  readonly content: string;
  readonly fallback: string;
}

/** Un texte qui ne se traduit pas : un pseudo, le nom d'une carte créée. */
export interface LiteralMessage {
  readonly text: string;
}

export function message(key: MessageKey, params?: MessageParams): KeyedMessage {
  return params === undefined ? { key } : { key, params };
}

export function contentMessage(
  content: string,
  fallback: string,
): ContentMessage {
  return { content, fallback };
}

export function literal(text: string): LiteralMessage {
  return { text };
}
