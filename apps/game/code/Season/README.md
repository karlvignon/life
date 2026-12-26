# Season

Calendrier des saisons, tel que le client le suit : où en est la partie dans
l'année, et vers quelle saison elle glisse.

La saison qui fait autorité est celle du moteur du serveur :
`apps/server/src/engine/season/season.ts` (`transitionAt`) et
`apps/server/src/engine/systems/season.system.ts`. Elle ne voyage pas dans
les trames : c'est une fonction du cycle, que le client recalcule depuis le
cycle reçu, avec le même calendrier.

Dans ce document, un chemin relatif part de ce dossier ; les autres sont
donnés depuis la racine du dépôt.

## Ce que la feature possède

| État                             | Rôle                                            | Écrivain           |
| -------------------------------- | ----------------------------------------------- | ------------------ |
| `SeasonStateResource` (Core)     | transition courante : saison, suivante, avancée | `season.progress`  |
| `SeasonCalendarResource` (privé) | saisons et durée, validées                      | fixée au lancement |

`SeasonStateResource` est déclarée dans
`apps/game/code/Core/Contracts/Season.contract.ts`. `installWeatherState`
(`apps/game/code/Weather/main.ts`) la lit à l'installation et exige donc que
Season soit enregistrée avant ; aucun système du client ne la lit ensuite.

Le calendrier (`Resources/SeasonCalendar.resource.ts`) est immuable. Les
saisons par défaut et leur durée sont dans
`apps/server/src/content/seasons.ts` ; une partie peut fournir les siennes
(`SeasonConfig`), que le client reçoit avec les règles de la partie
(`GameRulesConfig.season`, `apps/game/code/App/GameRules.ts`). Chaque saison
porte ses plages de vent et de température (`SeasonWeatherSnapshot`,
`apps/server/src/content/weather.ts`).

## API publique (`main.ts`)

| Export                                   | Usage                             |
| ---------------------------------------- | --------------------------------- |
| `registerSeasonFeature(runtime, config)` | calendrier, état initial, système |
| `SeasonConfig`                           | saisons et durée d'une partie     |
| `SEASON_SYSTEMS`                         | nom du système                    |

`registerSeasonFeature` est appelée par `installGameState`
(`apps/game/code/App/installGameState.ts`), après `installCoreState`.

Pas de vue : aucun affichage ne lit la saison aujourd'hui. Le panneau de
Weather (`apps/game/code/Weather/view.ts`) montre le vent et la température
de la météo reçue.

## Systèmes et ordre

| Système           | Phase                              | Quand                                             |
| ----------------- | ---------------------------------- | ------------------------------------------------- |
| `season.progress` | PreSimulation, étape `Environment` | à chaque frame ; n'écrit que si le cycle a changé |

L'état est une fonction du cycle (`SeasonCalendar.transitionAt(cycle)`) : il
ne s'accumule pas de frame en frame. Le cycle vient de
`net.replication-apply`, qui passe à l'étape `Clock`, avant `Environment` ;
cet ordre est figé par `apps/tests/App/FrameContract.test.ts`.

## Changements structurels

Aucun. La saison n'est pas une entité : c'est une ressource, il n'y en a
qu'une et rien ne la requête.

## Dépendances

Core, et `apps/server/src/content/` (`seasons.ts`, types de `weather.ts`).
