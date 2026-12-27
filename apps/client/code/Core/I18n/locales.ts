import account from "./locales/en/account.locales.en.json";
import app from "./locales/en/app.locales.en.json";
import cards from "./locales/en/cards.locales.en.json";
import core from "./locales/en/core.locales.en.json";
import deck from "./locales/en/deck.locales.en.json";
import devTools from "./locales/en/devTools.locales.en.json";
import lobby from "./locales/en/lobby.locales.en.json";
import map from "./locales/en/map.locales.en.json";
import objectives from "./locales/en/objectives.locales.en.json";
import player from "./locales/en/player.locales.en.json";
import weather from "./locales/en/weather.locales.en.json";

/**
 * Les phrases du client, par langue puis par espace : un espace par feature,
 * un fichier par espace et par langue (`locales/<langue>/`). L'anglais est la
 * langue de référence : ses fichiers donnent les clés.
 */
const en = {
  account,
  app,
  cards,
  core,
  deck,
  devTools,
  lobby,
  map,
  objectives,
  player,
  weather,
};

type Catalog = typeof en;

/** Les formes d'un pluriel portent un suffixe : la clé se donne sans lui. */
type WithoutPlural<Key extends string> =
  Key extends `${infer Base}_${"zero" | "one" | "two" | "few" | "many" | "other"}`
    ? Base
    : Key;

/** Chemins des phrases d'un espace : `issue.emailTaken`. */
type Leaves<Node> = {
  [Key in keyof Node & string]: Node[Key] extends string
    ? WithoutPlural<Key>
    : `${Key}.${Leaves<Node[Key]>}`;
}[keyof Node & string];

/** `espace:chemin.de.la.phrase`, telle que l'anglais la déclare. */
export type MessageKey = {
  [
    Namespace in keyof Catalog & string
  ]: `${Namespace}:${Leaves<Catalog[Namespace]>}`;
}[keyof Catalog & string];

/** Espace des textes du contenu de jeu : voir `ContentMessage`. */
export const CONTENT_NAMESPACE = "content";

export const DEFAULT_LANGUAGE = "en";

/** Une langue ajoutée ici, avec ses fichiers, est proposée au joueur. */
export const RESOURCES = { en } as const;

export type Language = keyof typeof RESOURCES;

export const LANGUAGES = Object.keys(RESOURCES) as Language[];
