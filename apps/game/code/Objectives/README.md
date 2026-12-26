# Objectives

Objectifs de la partie, tels que le client les reçoit et les affiche : ce
qu'une équipe doit tenir pour gagner, les points de chaque joueur, l'équipe
gagnante.

Le client ne compte aucun point et ne décide d'aucune victoire. Captures,
points et vainqueur sont dans le moteur du serveur : l'état dans
`apps/server/src/engine/objectives/objectives.ts`, les systèmes dans
`apps/server/src/engine/systems/capture.system.ts`, `score.system.ts` et
`victory.system.ts`. Ce que vaut un sacred-tree est dans
`apps/server/src/content/fixtures.ts`.

## Où vit quoi

| Fichier   | Porte                                     | Appelée par                                                                   |
| --------- | ----------------------------------------- | ----------------------------------------------------------------------------- |
| `main.ts` | `installObjectivesState(runtime, config)` | `installGameState` (`apps/game/code/App/installGameState.ts`)                 |
| `view.ts` | `registerObjectivesHud(runtime)`          | `registerGamePresentation` (`apps/game/code/App/registerGamePresentation.ts`) |

`main.ts` n'enregistre aucun système et ne charge pas Pixi. Dans ce
document, un chemin relatif part de ce dossier ; les autres sont donnés
depuis la racine du dépôt.

## Ce que la feature possède

| État                                 | Rôle                                         | Écrivain                                              |
| ------------------------------------ | -------------------------------------------- | ----------------------------------------------------- |
| `ObjectivesResource`                 | objectif, points par joueur, équipe gagnante | `net.replication-apply`, par `applyObjectives`        |
| `ObjectivesHudViewResource` (privée) | tableau des scores et bandeau Pixi           | `registerObjectivesHud`, puis `objectives.hud-render` |

`ObjectivesResource` (`Resources/Objectives.resource.ts`) est le pendant de
`ObjectivesState` côté serveur :

- `sacredTreesToWin` vient des règles de la partie (`victory`, reçu une fois
  à l'arrivée dans `SessionWelcome`,
  `apps/game/code/Net/Types/Protocol.type.ts`) ; `null` pour une partie sans
  fin. Personne ne l'écrit ensuite.
- `points` et `winnerTeamId` se répliquent à chaque trame
  (`ObjectivesReplica`, `Utilities/ObjectivesReplication.ts`). Un joueur sans
  point n'est pas dans la table ; `applyObjectives` n'écrit rien tant que rien
  ne change.

Les points ne sont pas une donnée du joueur : la feature Player ne les
connaît pas.

## API publique

`main.ts` :

| Export                                    | Usage                                                                                   |
| ----------------------------------------- | --------------------------------------------------------------------------------------- |
| `installObjectivesState(runtime, config)` | objectif de la partie, aucun point, aucun vainqueur                                     |
| `applyObjectives`, `ObjectivesReplica`    | port de réplication, appelé par `applyFrame` (`apps/game/code/Net/Storage/Snapshot.ts`) |
| `ObjectivesResource`, `Objectives`        | lire où en est la partie (lecture seule)                                                |
| `VictoryConfig`, `ObjectivesConfig`       | types de configuration, repris par `apps/game/code/App/GameRules.ts`                    |
| `OBJECTIVES_SYSTEMS`                      | noms des systèmes                                                                       |

`view.ts` : `registerObjectivesHud(runtime)` crée le tableau des scores et
le bandeau de fin de partie, et enregistre `objectives.hud-render`. À appeler
après `registerPlayerClient` (il lit le joueur actif).

## Affichage

- **Tableau des scores** (`Rendering/Scoreboard.renderer.ts`) : les points de
  chaque équipe, somme de ceux de ses joueurs (`teamScores`,
  `Utilities/MatchScore.ts`), et l'objectif. Masqué pour une partie sans
  objectif.
- **Bandeau de fin** (`Rendering/MatchBanner.renderer.ts`) : « Victory » ou
  « Defeat » selon l'équipe du joueur actif (`presentMatchBanner`), aux
  couleurs de l'équipe gagnante. Il n'intercepte aucun clic : la carte reste
  consultable.

Le tableau montre des points, la victoire se compte en sacred-trees tenus :
les deux coïncident tant qu'un arbre vaut un point.

Une partie gagnée est figée par le serveur, qui refuse alors chaque commande
avec `MATCH_ENDED` ; le texte du refus est dans
`apps/game/code/Cards/Rendering/presentPlayRejection.ts`.

## Systèmes et ordre

| Système                 | Phase        | Rôle                                         |
| ----------------------- | ------------ | -------------------------------------------- |
| `objectives.hud-render` | Render (vue) | tableau des scores, bandeau de fin de partie |

Les deux vues ne redessinent rien tant que ce qu'elles montrent ne change
pas.

## Changements structurels

Aucun.

## Dépendances

Core (joueurs, équipes et joueur actif par
`apps/game/code/Core/Contracts/Player.contract.ts`), et le contenu du
serveur (`apps/server/src/content/` : `players.ts`, `teams.ts`).
