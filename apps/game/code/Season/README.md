# Season

Calendrier des saisons : où en est la partie dans l'année, et vers quelle
saison elle glisse.

## Ce que la feature possède

| État                             | Rôle                                            | Écrivain           |
| -------------------------------- | ----------------------------------------------- | ------------------ |
| `SeasonStateResource` (Core)     | transition courante : saison, suivante, avancée | `season.progress`  |
| `SeasonCalendarResource` (privé) | saisons et durée, validées                      | fixée au lancement |

`SeasonStateResource` est déclarée dans `Core/Contracts/Season.contract.ts` :
Weather la lit sans connaître le calendrier.

Les saisons par défaut et leur durée sont dans `constants.ts` ; une partie
peut fournir les siennes (`SeasonConfig`). Chaque saison porte ses plages de
vent et de température (`shared/contracts/Weather`).

## API publique (`main.ts`)

| Export                                   | Usage                                           |
| ---------------------------------------- | ----------------------------------------------- |
| `registerSeasonFeature(runtime, config)` | calendrier, état initial, système               |
| `SEASON_SYSTEMS`                         | noms des systèmes, pour les dépendances d'ordre |

Pas de `view.ts` : la saison s'affiche dans le panneau de Weather.

## Systèmes et ordre

| Système           | Phase                              | Quand                                             |
| ----------------- | ---------------------------------- | ------------------------------------------------- |
| `season.progress` | PreSimulation, étape `Environment` | à chaque frame ; n'écrit que si le cycle a changé |

L'état est une fonction du cycle (`SeasonCalendar.transitionAt(cycle)`) : il
ne s'accumule pas de frame en frame, et se recalcule à l'identique sur une
autre machine.

## Changements structurels

Aucun. La saison n'est pas une entité : c'est un modèle de domaine lu comme
une ressource, il n'y en a qu'une et rien ne la requête.

## Dépendances

Core seulement.
