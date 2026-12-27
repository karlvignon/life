import { createInstance } from "i18next";
import {
  CONTENT_NAMESPACE,
  DEFAULT_LANGUAGE,
  RESOURCES,
  type Language,
} from "./locales";
import type { Message, MessageParams } from "./Message";

/**
 * L'instance i18next du client : une par application, que tout affichage
 * partage. Les phrases sont chargées avec le code, donc prêtes dès l'import.
 */
export const i18n = createInstance();

void i18n.init({
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  resources: RESOURCES,
  initAsync: false,
  // Les textes vont dans un canvas ou dans du texte de DOM, jamais dans du HTML.
  interpolation: { escapeValue: false },
});

/** Le texte à afficher pour ce message, dans la langue courante. */
export function translate(message: Message): string {
  if ("text" in message) return message.text;
  if ("content" in message) {
    // L'espace est donné à part : un identifiant de contenu peut contenir
    // `:` (`flora:poison-flora`), qu'i18next lirait comme un séparateur.
    return i18n.t(message.content, {
      ns: CONTENT_NAMESPACE,
      nsSeparator: false,
      defaultValue: message.fallback,
    });
  }
  return i18n.t(message.key, translateParams(message.params));
}

/** Les paramètres d'une phrase : ceux qui sont des messages sont traduits. */
function translateParams(
  params: MessageParams | undefined,
): Record<string, string | number> {
  const values: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(params ?? {})) {
    values[name] = typeof value === "object" ? translate(value) : value;
  }
  return values;
}

export function currentLanguage(): Language {
  return i18n.language as Language;
}

export async function setLanguage(language: Language): Promise<void> {
  await i18n.changeLanguage(language);
}
