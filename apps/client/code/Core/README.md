# Core

Le socle du client : noyau ECS, boucle de frame, files d'événements,
contrats lus par plusieurs features, plateforme et entrées du joueur local.
Core n'importe aucune feature, et tout y est public pour les autres.

Le monde du client est une réplique : il n'a aucune règle de jeu. L'horloge
de la partie (production des cycles, bornes de vitesse) est dans le moteur du
serveur : `apps/server/src/engine/clock/clock.ts` et
`apps/server/src/engine/systems/clock.system.ts` ; le pas de durée fixe de
l'hôte est `apps/server/src/rooms/FixedTimestep.ts`. Voir
`docs/ARCHITECTURE.md` §13 et `apps/server/README.md`.

Dans ce document, un chemin relatif part de ce dossier ; les autres sont
donnés depuis la racine du dépôt.

L'affichage Pixi de la feature est dans `apps/game/code/Core/` : `view.ts`,
`Rendering/`, les `*Render.system.ts` et les `*View.resource.ts` cités ici se
lisent depuis ce dossier-là. Tout le reste tourne sans affichage, et sert tel
quel à un autre affichage.

## Portes

| Porte                                                       | Rôle                                                                    |
| ----------------------------------------------------------- | ----------------------------------------------------------------------- |
| `main.ts` : `installCoreState(runtime, config)`             | files d'événements et leur vidage, cycle et vitesse reçus de l'autorité |
| `main.ts` : `registerCoreClient(runtime, platform, config)` | plateforme, écran, entrées, contrôles, réglages d'affichage             |
| `view.ts` : `registerCoreView(runtime, stage)`              | scène Pixi ; à appeler après `registerCoreClient`, avant toute vue      |

`installCoreState` est appelée par `installGameState`
(`apps/client/code/App/installGameState.ts`), `registerCoreClient` par
`registerClient` (`apps/client/code/App/registerClient.ts`), `registerCoreView`
par `apps/game/code/App/registerGamePresentation.ts`.

`main.ts` exporte aussi `CORE_SYSTEMS`, et le port de réplication de
l'horloge (`Runtime/SimulationClock.ts`) : `applySimulationClock`, par lequel
`net.replication-apply` écrit le cycle et la vitesse.

`main.ts` ne charge pas Pixi ; seul `view.ts` enregistre la scène.
`apps/tests/App/HeadlessClient.test.ts` vérifie que le client entier tourne
sans Pixi.

## Organisation

| Dossier                 | Contenu                                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ECS/`                  | `World`, composants, tags, requêtes, `CommandBuffer`, `Scheduler` (voir `ECS/Scheduler.md`) ; `ECS/Testing/AccessRecorder.ts` pour le contrat de frame |
| `Contracts/`            | composants et ressources lus par plusieurs features, un fichier par domaine propriétaire                                                               |
| `Display/`              | géométrie d'écran des cases, carrées ou hexagonales : `MapDisplay`, `createMapDisplay`                                                                 |
| `Events/`               | files d'événements de frame (`defineFrameEvents`)                                                                                                      |
| `Runtime/`              | `GameRuntime`, ressources (`RuntimeResources.ts`, `ClientResources.ts`), plateforme abstraite (`GamePlatform`, `FakePlatform`), `SimulationClock.ts`   |
| `Resources/`, `Types/`  | contrôles du joueur local (`Controls`, `GAME_COMMANDS`)                                                                                                |
| `Systems/`              | `InputSystem`, `RenderTimerSystem`, `FrameEndSystem`, `EventFlushSystem`                                                                               |
| `Rendering/`, `view.ts` | calques Pixi (`createUiLayer`, `layoutUiLayer`, `StageResource`), `ParentLayoutBounds`                                                                 |
| `Infrastructure/`       | plateforme Pixi (`PixiPlatform`)                                                                                                                       |

## Ce que Core possède

Reçu de l'autorité :

| État                      | Rôle                                 | Écrivain                                                                         |
| ------------------------- | ------------------------------------ | -------------------------------------------------------------------------------- |
| `SimulationStepResource`  | dernier cycle produit par l'autorité | `net.replication-apply`, par `applySimulationClock`                              |
| `SimulationSpeedResource` | cycles par seconde, et bornes        | `net.replication-apply`, par `applySimulationClock` ; bornes fixées au lancement |

Le client ne produit aucun cycle : il reçoit le numéro du dernier, dans une
trame (`apps/client/code/Net/Systems/ReplicationApply.system.ts`).

Propre au client :

| État                                                       | Rôle                                               | Écrivain                                                                           |
| ---------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `DeltaTimeResource`                                        | durée de la frame                                  | `GameRuntime.tick`                                                                 |
| `FrameEventQueuesResource`                                 | files d'événements du monde                        | `defineFrameEvents(...).install` ; vidées par `core.event-flush`                   |
| `SimulationControlEvents`                                  | intention `simulation:set-speed`                   | qui demande (`dev-tools.ui-input`) ; lue par `net.command-uplink`                  |
| `InputStateResource`                                       | pointeur, molette et touches de la frame           | `core.input` et les écouteurs de la plateforme ; vidé par `core.frame-end`         |
| `ScreenSizeResource`, `FrameStatsResource`                 | écran, mesures de frame                            | `core.input`, `core.render-timer`, `core.frame-end`                                |
| `PlatformResource`, `UiLayersResource`, `ControlsResource` | plateforme, racines d'interface, contrôles         | fixés à l'enregistrement ; `createUiLayer` (calques)                               |
| `SessionRequestsResource`                                  | ce que le joueur demande à l'application (`leave`) | `dev-tools.ui-input` ; lue par `GameClient` (`apps/client/code/App/GameClient.ts`) |
| `StageResource`                                            | racine de la scène Pixi                            | `registerCoreView`                                                                 |

Les contrats de `Contracts/` appartiennent chacun à une feature, nommée en
tête du fichier : Core les héberge pour que leurs lecteurs ne dépendent pas
du propriétaire. `Contracts/Simulation.contract.ts` est celui de Core ;
`Contracts/DevSettings.contract.ts` porte les drapeaux d'affichage de
DevTools, que `registerCoreClient` installe à leur valeur de lancement ;
`Contracts/Placement.contract.ts` est à Cards : `PlacementAimResource` dit si
le clic de pose est pris par une carte sélectionnée, pour que Map ne le
prenne pas pour un focus de caméra.

Le libellé d'une liaison de contrôle (`ControlBinding.label`,
`Types/Controls.type.ts`) est un `Message` (`I18n/Message.ts`), que l'affichage
traduit (`translate`) : une touche seule se montre telle quelle (`literal`), un
bouton de souris ou une touche tenue avec Maj est une phrase de l'espace `core`
(`I18n/locales/en/core.locales.en.json`). Une liaison sans libellé est refusée.

## Entrées

`core.input` échantillonne la plateforme (`GamePlatform`,
`Runtime/Platform.ts`) au début de chaque frame. Les événements discrets
(clic, touche, molette) sont mis en file par ses écouteurs entre deux frames,
et consommés par `core.frame-end` ; les écouteurs sont retirés à la
destruction du runtime.

| `InputState`                    | Contenu                                                                                                                             | Vie                           |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `pointer`                       | position du pointeur, et s'il survole l'interface ; `null` hors de la surface                                                       | échantillonné à chaque frame  |
| `pointerMotion`                 | déplacement du pointeur depuis la frame précédente ; nul quand il vient d'entrer                                                    | échantillonné à chaque frame  |
| `buttonsHeld`, `keysHeld`       | boutons du pointeur (`getHeldButtons`) et touches tenus au début de la frame                                                        | échantillonnés à chaque frame |
| `pointerPresses`, `keysPressed` | clics et touches enfoncées depuis la frame précédente                                                                               | vidés en fin de frame         |
| `wheel`                         | crans de molette depuis la frame précédente (`onWheel`), positifs vers le joueur ; ignorés tant que le pointeur survole l'interface | remis à zéro en fin de frame  |

`FakePlatform` (`Runtime/FakePlatform.ts`) pilote ces entrées dans un test :
`press`, `pressKey`, `holdKeys`, `holdButtons`, `wheel`.

Aucun système ne nomme une touche ni un bouton : il désigne une commande de
`GAME_COMMANDS` (`Types/Controls.type.ts`), que `ControlsResource` lie à une
touche ou à un bouton. Celles de la caméra : `panCamera…` et
`zoomCameraIn` / `zoomCameraOut`, et pour une caméra en orbite
`rotateCameraLeft` / `rotateCameraRight` (touches), `dragRotateCamera` (bouton
tenu : glisser le pointeur fait tourner) et `focusCamera` (clic sur une case,
du même bouton que `placeSelectedCard`). Ce qu'elles font est décrit dans
`apps/client/code/Map/README.md`.

## Textes

Le code commun n'écrit aucune phrase : il rend des `Message`
(`I18n/Message.ts`), et chaque affichage les traduit par `translate`
(`I18n/translate.ts`) au moment de dessiner. Un test du code commun compare
des messages, pas des phrases.

| Message                      | Pour quoi                                                      | Ce que `translate` rend                               |
| ---------------------------- | -------------------------------------------------------------- | ----------------------------------------------------- |
| `message(clé, valeurs?)`     | une phrase que le client écrit                                 | la phrase de la clé, dans la langue courante          |
| `contentMessage(clé, repli)` | un texte du contenu de `apps/shared` (carte, essence, équipe…) | sa traduction dans l'espace `content`, sinon le repli |
| `literal(texte)`             | une donnée de joueur (pseudo, nom d'une carte créée)           | le texte, tel quel                                    |

- Une clé s'écrit `espace:chemin.clé`. Il y a un espace par feature, et un
  fichier par espace et par langue : `I18n/locales/en/<espace>.locales.en.json`.
  Le type `MessageKey` est déduit de ces fichiers : une clé absente ne compile
  pas.
- Une valeur d'une phrase est un nombre, une chaîne ou un autre `Message`,
  traduit à son tour. Un pluriel s'écrit à la façon d'i18next (`xxx_one`,
  `xxx_other`, valeur `count`).
- L'anglais est la langue de référence, et la seule pour l'instant. Une langue
  s'ajoute par un dossier `locales/<langue>/` et une entrée dans
  `I18n/locales.ts`.
- Une clé de contenu que plusieurs features nomment (équipe, essence, famille,
  carte) est écrite une fois, dans `I18n/content.ts`. L'espace `content` n'a
  pas encore de fichier : le texte du contenu s'affiche tel qu'il est écrit
  dans `apps/shared`.

## La frame

Une frame du client est `GameClient.frame()`
(`apps/client/code/App/GameClient.ts`) : la session avance, les trames reçues
sont remises au monde (`receiveFrames`), `GameRuntime.tick` fait tourner les
phases, puis les commandes du joueur partent (`drainCommands`).

Six phases, dans l'ordre : `Input`, `PreSimulation`, `Simulation`,
`PostSimulation`, `RenderExtraction`, `Render`. Les commandes structurelles
d'une phase sont appliquées à sa fin, ou abandonnées si un système échoue.
Aucun système du client ne tourne en `Simulation`.

`PreSimulation` est découpée en étapes nommées (`PreSimulationStage`,
`Contracts/Simulation.contract.ts`) :

| Étape         | Système                                                     |
| ------------- | ----------------------------------------------------------- |
| `Clock`       | `net.replication-apply` applique les trames reçues          |
| `Environment` | `season.progress` recalcule la saison depuis le cycle reçu  |
| `Commands`    | `net.command-uplink` met les demandes du joueur en partance |

Les systèmes de Core bornent la frame :

| Système             | Phase    | Rôle                                                 |
| ------------------- | -------- | ---------------------------------------------------- |
| `core.input`        | `Input`  | premier : pointeur, touches tenues, écran, fréquence |
| `core.render-timer` | `Render` | premier : début de la mesure du rendu                |
| `core.event-flush`  | `Render` | en fin de frame : vide toutes les files d'événements |
| `core.frame-end`    | `Render` | dernier : vide les entrées du joueur, clôt la mesure |

Règles d'ordre :

- seul Core écrit une priorité numérique ; une feature se place par étape de
  `PreSimulation` ;
- à l'intérieur d'une étape ou d'une phase, l'ordre se déclare par `after` /
  `before`, avec les noms exportés (`MAP_SYSTEMS`, `CARDS_SYSTEMS`…) ;
- un système porte le nom de sa feature (`map.hover-input`) ;
- les accès réels d'un système sont inclus dans ses `reads` / `writes`, et un
  type n'a d'écrivains que dans une feature, sauf exception listée.

`apps/tests/App/FrameContract.test.ts` fige l'ordre complet des systèmes du
client et vérifie ces règles, sur un client mené par `apps/tests/LocalSession.ts` ;
les façades de service admises sont dans `apps/tests/App/serviceCoverage.ts`.

## Événements de frame

`defineFrameEvents<TEventMap>(name)` crée la file typée d'une feature. Deux usages :

- intentions : n'importe qui émet, la feature propriétaire est seule à lire ;
- faits : la feature propriétaire est seule à émettre, ses dépendants lisent
  plus tard dans la même frame.

`core.event-flush` (`Systems/EventFlush.system.ts`) vide toutes les files en
fin de frame : un événement vit une frame.

Un fait décidé par l'autorité ne traverse pas le réseau par sa file : il
arrive dans une trame, et `net.replication-apply` le republie dans la file de
la feature propriétaire.

## Vitesse de simulation

Le client ne change pas la vitesse lui-même. `SimulationControlEvents` porte
l'intention `simulation:set-speed` ; `net.command-uplink` l'envoie en
commande `set-speed`, et la vitesse en vigueur revient dans une trame.

La règle est au serveur : la commande est appliquée par
`apps/server/src/engine/commands/setSpeed.ts`, qui ramène la valeur dans les
bornes de la partie (`resolveSpeedBounds`,
`apps/server/src/engine/clock/clock.ts`). C'est une commande de réglage : la
room ne l'accepte que d'un serveur de développement.

## Dépendances

Aucune feature. Core lit les valeurs par défaut de
`apps/shared/content/simulationSpeed.ts` ; ses contrats lisent des types
de `apps/shared/content/`.
