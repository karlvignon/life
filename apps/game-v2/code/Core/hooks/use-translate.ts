import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import type { MessageKey } from "@/client/code/Core/I18n/locales";
import {
  message,
  type Message,
  type MessageParams,
} from "@/client/code/Core/I18n/Message";
import { translate } from "@/client/code/Core/I18n/translate";

/** Traduit un message du code commun, ou une clé donnée par le composant. */
export type Translate = (
  text: Message | MessageKey,
  params?: MessageParams,
) => string;

/**
 * La traduction, pour un composant. Il se redessine au changement de langue :
 * c'est `useTranslation` qui l'y abonne.
 */
export function useTranslate(): Translate {
  const { i18n } = useTranslation();
  const language = i18n.language;
  return useCallback<Translate>(
    (text, params) =>
      translate(typeof text === "string" ? message(text, params) : text),
    // La fonction change avec la langue : ce qui en dépend se recalcule.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language],
  );
}
