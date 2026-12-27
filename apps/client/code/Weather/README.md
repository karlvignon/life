# Weather

Météo du cycle courant, telle que le client la reçoit et l'affiche : vent et
température.

Le client ne calcule aucune météo. Elle est décidée par le moteur du
serveur : météo saisonnière et composition avec l'override dans
`apps/server/src/engine/weather/weather.ts`, appliquées à chaque pas par
`apps/server/src/engine/systems/weather.system.ts` ; l'override se pose par
la commande `apps/server/src/engine/commands/setWeatherOverride.ts`.

## Où vit quoi

| Fichier   | Porte                                   | Appelée par                                                                   |
| --------- | --------------------------------------- | ----------------------------------------------------------------------------- |
| `main.ts` | `installWeatherState(runtime)`          | `installGameState` (`apps/client/code/App/installGameState.ts`)               |
| `view.ts` | `registerWeatherPanel(runtime, config)` | `registerGamePresentation` (`apps/game/code/App/registerGamePresentation.ts`) |

`main.ts` n'enregistre aucun système et ne charge pas Pixi. Dans ce
document, un chemin relatif part de ce dossier ; les autres sont donnés
depuis la racine du dépôt.

L'affichage Pixi de la feature est dans `apps/game/code/Weather/` : `view.ts`,
`Rendering/`, les `*Render.system.ts` et les `*View.resource.ts` cités ici se
lisent depuis ce dossier-là. Tout le reste tourne sans affichage, et sert tel
quel à un autre affichage.

## Ce que la feature possède

| État                                | Rôle                                    | Écrivain                                                          |
| ----------------------------------- | --------------------------------------- | ----------------------------------------------------------------- |
| `WeatherSnapshotResource` (Core)    | météo effective                         | `net.replication-apply`, par `applyWeather`                       |
| `WeatherOverrideResource`           | override en vigueur, ou `null`          | `net.replication-apply`, par `applyWeather`                       |
| `WeatherUiEvents`                   | intention `weather:override`            | qui demande (`dev-tools.ui-input`) ; lue par `net.command-uplink` |
| `WeatherPanelViewResource` (privée) | panneau Pixi et ce qu'il a déjà dessiné | `registerWeatherPanel`, puis `weather.panel-render`               |

`WeatherSnapshotResource` est déclarée dans
`apps/client/code/Core/Contracts/Weather.contract.ts` : Attributes (base des
attributs `degrees` et `windStrength`) et DevTools la lisent sans dépendre
de Weather. Le snapshot est immuable et `applyWeather`
(`Utilities/WeatherReplication.ts`) ne le remplace que si la météo change :
comparer sa référence suffit pour savoir s'il faut redessiner.

`installWeatherState` pose une météo neutre (vent et température à zéro),
que la première trame remplace. La météo saisonnière masquée par un override
reste chez le serveur : la trame ne porte que la météo effective et
l'override (`WeatherReplica`).

## API publique

`main.ts` :

| Export                           | Usage                                                        |
| -------------------------------- | ------------------------------------------------------------ |
| `installWeatherState(runtime)`   | snapshot neutre, override vide, file d'intentions            |
| `applyWeather`, `WeatherReplica` | port de réplication : aligner la météo sur celle d'une trame |
| `WeatherUiEvents`                | demander un override                                         |
| `WeatherOverrideResource`        | lire l'override en vigueur (lecture seule)                   |
| `WeatherPanelConfig`             | placement du panneau                                         |

`view.ts` : `registerWeatherPanel(runtime, config)` crée le panneau et
enregistre `weather.panel-render`.

## Override

L'override masque la météo saisonnière sans l'altérer. C'est une commande
de réglage : le serveur ne l'accepte que s'il est de développement.

- Une demande est une donnée : `{ override: { enabled, windStrength, degrees } }`,
  ou `{ override: null }` pour le retirer.
- `enabled: false` garde les valeurs en réserve sans les appliquer.
- `net.command-uplink` l'envoie en commande `weather-override` ; son effet
  revient par la trame, dans `WeatherSnapshotResource` et
  `WeatherOverrideResource`.

Personne d'autre que `net.replication-apply` n'écrit
`WeatherOverrideResource` : le panneau de debug la lit pour s'afficher et
passe par l'intention pour la changer.

## Systèmes et ordre

| Système                | Phase        | Quand                               |
| ---------------------- | ------------ | ----------------------------------- |
| `weather.panel-render` | Render (vue) | quand le snapshot ou l'écran change |

`net.replication-apply` passe en PreSimulation : tout ce qui lit la météo
ensuite dans la frame voit celle de la dernière trame reçue.

## Changements structurels

Aucun : Weather n'a pas d'entité.

## Dépendances

Core, Season et les types de `apps/shared/content/weather.ts`.
`installWeatherState` lit `SeasonStateResource` : Season s'enregistre avant,
sinon l'appel échoue avec un message qui le dit.
