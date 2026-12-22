# Weather

Météo du cycle courant : vent et température, calculés depuis la saison et
publiés pour les règles de la simulation.

## Ce que la feature possède

| État                              | Rôle                                         | Écrivain                                |
| --------------------------------- | -------------------------------------------- | --------------------------------------- |
| `WeatherSnapshotResource` (Core)  | météo effective, lue par les autres features | `weather.publish`                       |
| `SeasonalWeatherResource` (privé) | météo issue des saisons, sous tout override  | `weather.seasonal`                      |
| `WeatherOverrideResource`         | override en vigueur, ou `null`               | `weather.publish`                       |
| `WeatherConfigResource` (privé)   | intervalles et graines de variation          | fixée au lancement                      |
| `WeatherUiEvents`                 | intention `weather:override`                 | qui demande ; lue par `weather.publish` |

`WeatherSnapshotResource` est déclarée dans `Core/Contracts/Weather.contract.ts` :
Plants et l'affichage la lisent sans dépendre de Weather. Le snapshot est
immuable et n'est remplacé que si la météo change : comparer sa référence
suffit pour savoir s'il faut redessiner.

## API publique (`main.ts`)

| Export                                           | Usage                                           |
| ------------------------------------------------ | ----------------------------------------------- |
| `registerWeatherFeature(runtime, { variation })` | ressources et systèmes de simulation            |
| `WeatherUiEvents`                                | demander un override                            |
| `WeatherOverrideResource`                        | lire l'override en vigueur (lecture seule)      |
| `computeSeasonalWeather(transition, config)`     | météo saisonnière d'un cycle, fonction pure     |
| `WEATHER_SYSTEMS`                                | noms des systèmes, pour les dépendances d'ordre |

`view.ts` enregistre le panneau météo (`registerWeatherPanel`).

## Override

L'override masque la météo saisonnière sans l'altérer : celle-ci continue
d'être calculée, et reprend à la frame où l'override est coupé.

- Une demande est une donnée : `{ override: { enabled, windStrength, degrees } }`,
  ou `{ override: null }` pour le retirer.
- `weather.publish` l'applique dans la frame où elle est émise et en garde sa
  propre copie figée.
- Une demande incomplète ou non finie est refusée : l'override précédent reste.
- `enabled: false` garde les valeurs en réserve sans les appliquer.

Personne d'autre n'écrit `WeatherOverrideResource` : le panneau de debug la lit
pour s'afficher et passe par l'intention pour la changer.

## Systèmes et ordre

| Système                | Phase                              | Quand                                        |
| ---------------------- | ---------------------------------- | -------------------------------------------- |
| `weather.seasonal`     | PreSimulation, étape `Environment` | après `season.progress` ; une fois par cycle |
| `weather.publish`      | PreSimulation, étape `Environment` | après `weather.seasonal` ; à chaque frame    |
| `weather.panel-render` | Render                             | quand le snapshot ou l'écran change          |

L'étape `Environment` précède `Upkeep` et `Commands` : tout ce qui se joue
dans la frame voit la météo du cycle.

## Déterminisme

`Utilities/WeatherMath.ts` est pur : la météo d'un cycle ne dépend que de la
transition de saison et de la configuration (intervalles, graines). Deux
machines qui partagent la configuration obtiennent la même météo, quel que
soit le chemin pour atteindre le cycle.

## Changements structurels

Aucun : Weather n'a pas d'entité.

## Dépendances

Core et Season. `registerWeatherFeature` lit `SeasonStateResource` pour
calculer la météo initiale : Season s'enregistre avant, sinon l'appel échoue
avec un message qui le dit.
