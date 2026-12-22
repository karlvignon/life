# Core

Le socle commun : noyau ECS, boucle de frame, plateforme, entrées, horloge de
simulation et contrats partagés. Core n'importe aucune feature.

## Organisation

| Dossier                 | Contenu                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| `ECS/`                  | `World`, composants, tags, requêtes, `CommandBuffer`, `Scheduler` (voir `ECS/Scheduler.md`) |
| `Contracts/`            | composants et ressources lus par plusieurs features, un fichier par domaine propriétaire    |
| `Events/`               | files d'événements de frame (`defineFrameEvents`)                                           |
| `Runtime/`              | `GameRuntime`, plateforme abstraite, ressources de runtime                                  |
| `Rendering/`, `view.ts` | calques Pixi ; jamais chargés par la simulation                                             |
| `Infrastructure/`       | plateforme Pixi                                                                             |

`main.ts` enregistre la simulation et ne charge pas Pixi ; `view.ts` enregistre
la scène. `App/HeadlessSimulation.test.ts` vérifie que la simulation tourne
sans Pixi.

## Ce que Core possède

| État                                       | Rôle                                  | Écrivain                                                       |
| ------------------------------------------ | ------------------------------------- | -------------------------------------------------------------- |
| `SimulationStepResource`                   | cycle courant, pas ouvert ou non      | `core.game-clock` (`cycle`), `core.simulation-step` (`active`) |
| `SimulationSpeedResource`                  | cycles par seconde et bornes          | `core.game-clock`                                              |
| `GameClockResource`                        | temps accumulé vers le prochain cycle | `core.game-clock`                                              |
| `InputStateResource`                       | pointeur et touches de la frame       | `core.input`, vidé par `core.frame-end`                        |
| `ScreenSizeResource`, `FrameStatsResource` | écran, mesures de frame               | `core.input`, `core.render-timer`, `core.frame-end`            |
| `SimulationControlEvents`                  | intention `simulation:set-speed`      | qui demande ; lue par `core.game-clock`                        |

Les contrats de `Contracts/` appartiennent chacun à une feature, nommée en
tête du fichier avec ses écrivains : Core les héberge pour que leurs lecteurs
ne dépendent pas du propriétaire.

## La frame

Six phases, dans l'ordre : `Input`, `PreSimulation`, `Simulation`,
`PostSimulation`, `RenderExtraction`, `Render`. Les commandes structurelles
d'une phase sont appliquées à sa fin, ou abandonnées si un système échoue.

`PreSimulation` est découpée en étapes nommées (`PreSimulationStage`) :

| Étape         | Ce qui s'y passe                                         |
| ------------- | -------------------------------------------------------- |
| `Clock`       | l'horloge applique la vitesse demandée, produit le cycle |
| `Step`        | la porte de pas ouvre ou non le pas de simulation        |
| `Environment` | saison, puis météo                                       |
| `Upkeep`      | récupération de stamina, expiration des modificateurs    |
| `Commands`    | commandes de jeu : cartes, vidage                        |

Règles d'ordre, vérifiées par `App/FrameContract.test.ts` :

- seul Core écrit une priorité numérique (`core.input`, `core.render-timer`,
  `core.frame-end`, bornes de la frame) ; une feature se place par étape ;
- à l'intérieur d'une étape ou d'une phase, l'ordre se déclare par `after` /
  `before`, avec les noms exportés (`CORE_SYSTEMS`, `MAP_SYSTEMS`…) ;
- un système qui ne tourne qu'une fois par cycle déclare
  `runIf = simulationStepActive` ;
- les accès réels d'un système sont inclus dans ses `reads` / `writes`, et un
  type n'a d'écrivains que dans une feature, sauf exception listée.

## Événements de frame

`defineFrameEvents<TMap>(name)` crée la file typée d'une feature. Deux usages :

- intentions : n'importe qui émet, la feature propriétaire est seule à lire ;
- faits : la feature propriétaire est seule à émettre, ses dépendants lisent
  plus tard dans la même frame.

`core.frame-end` vide toutes les files : un événement vit une frame.

## Vitesse de simulation

`SimulationControlEvents` porte `simulation:set-speed`. `core.game-clock`
ramène la valeur dans les bornes fixées au lancement, refuse une valeur non
finie, et l'applique avant de faire avancer l'horloge. Au plus un cycle est
produit par frame.

## Dépendances

Aucune.
