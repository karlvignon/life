# Objectives

Objectifs de la partie, tels que le client les reçoit et les affiche : ce
qu'une équipe doit tenir pour gagner, les points de chaque joueur, l'équipe
gagnante.

Le client ne compte aucun point et ne décide d'aucune victoire. Captures,
points et vainqueur sont dans le moteur du serveur : l'état dans
`apps/server/src/engine/objectives/objectives.ts`, les systèmes dans
`apps/server/src/engine/systems/capture.system.ts`, `score.system.ts` et
`victory.system.ts`. Ce que vaut un sacred-tree est dans
`apps/shared/content/fixtures.ts`.

## Où vit quoi

| Fichier   | Porte                                     | Appelée par                                                                   |
| --------- | ----------------------------------------- | ----------------------------------------------------------------------------- |
| `main.ts` | `installObjectivesState(runtime, config)` | `installGameState` (`apps/client/code/App/installGameState.ts`)               |
| `view.ts` | `registerObjectivesHud(runtime)`          | `registerGamePresentation` (`apps/game/code/App/registerGamePresentation.ts`) |

`main.ts` n'enregistre aucun système et ne charge pas Pixi. Dans ce
document, un chemin relatif part de ce dossier ; les autres sont donnés
depuis la racine du dépôt.

L'affichage Pixi de la feature est dans `apps/game/code/Objectives/` : `view.ts`,
`Rendering/`, les `*Render.system.ts` et les `*View.resource.ts` cités ici se
lisent depuis ce dossier-là. Tout le reste tourne sans affichage, et sert tel
quel à un autre affichage.

## Ce que la feature possède

| État                                 | Rôle                                         | Écrivain                                              |
| ------------------------------------ | -------------------------------------------- | ----------------------------------------------------- |
| `ObjectivesResource`                 | objectif, points par joueur, équipe gagnante | `net.replication-apply`, par `applyObjectives`        |
| `ObjectivesHudViewResource` (privée) | tableau des scores et bandeau Pixi           | `registerObjectivesHud`, puis `objectives.hud-render` |

`ObjectivesResource` (`Resources/Objectives.resource.ts`) est le pendant de
`ObjectivesState` côté serveur :

- `sacredTreesToWin` vient des règles de la partie (`victory`, reçu une fois
  à l'arrivée dans `SessionWelcome`,
  `apps/client/code/Net/Types/Protocol.type.ts`) ; `null` pour une partie sans
  fin. Personne ne l'écrit ensuite.
- `points` et `winnerTeamId` se répliquent à chaque trame
  (`ObjectivesReplica`, `Utilities/ObjectivesReplication.ts`). Un joueur sans
  point n'est pas dans la table ; `applyObjectives` n'écrit rien tant que rien
  ne change.

Les points ne sont pas une donnée du joueur : la feature Player ne les
connaît pas.

## API publique

`main.ts` :

| Export                                    | Usage                                                                                     |
| ----------------------------------------- | ----------------------------------------------------------------------------------------- |
| `installObjectivesState(runtime, config)` | objectif de la partie, aucun point, aucun vainqueur                                       |
| `applyObjectives`, `ObjectivesReplica`    | port de réplication, appelé par `applyFrame` (`apps/client/code/Net/Storage/Snapshot.ts`) |
| `ObjectivesResource`, `Objectives`        | lire où en est la partie (lecture seule)                                                  |
| `VictoryConfig`, `ObjectivesConfig`       | types de configuration, repris par `apps/client/code/App/GameRules.ts`                    |
| `OBJECTIVES_SYSTEMS`                      | noms des systèmes                                                                         |

`view.ts` : `registerObjectivesHud(runtime)` crée le tableau des scores et
le bandeau de fin de partie, et enregistre `objectives.hud-render`. À appeler
après `registerPlayerClient` (il lit le joueur actif).

## Affichage

- **Tableau des scores** (`Rendering/Scoreboard.renderer.ts`) : les points de
  chaque équipe, somme de ceux de ses joueurs (`teamScores`,
  `Utilities/MatchScore.ts`), et l'objectif. Masqué pour une partie sans
  objectif.
- **Bandeau de fin** (`Rendering/MatchBanner.renderer.ts`) : victoire ou
  défaite selon l'équipe du joueur actif (`presentMatchBanner`), aux
  couleurs de l'équipe gagnante. Il n'intercepte aucun clic : la carte reste
  consultable.

`Utilities/MatchScore.ts` n'écrit aucune phrase : il rend des `Message`
(`apps/client/code/Core/I18n/Message.ts`), que chaque affichage traduit avec
`translate`. Les phrases sont dans l'espace `objectives`
(`apps/client/code/Core/I18n/locales/en/objectives.locales.en.json`) ; le nom
d'une équipe vient du contenu de jeu (`teamLabel`, clé
`teams.<teamId>.label`).

Le tableau montre des points, la victoire se compte en sacred-trees tenus :
les deux coïncident tant qu'un arbre vaut un point.

Une partie gagnée est figée par le serveur, qui refuse alors chaque commande
avec `MATCH_ENDED` ; le texte du refus est dans
`apps/client/code/Cards/Utilities/presentPlayRejection.ts`.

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
`apps/client/code/Core/Contracts/Player.contract.ts`), et le contenu
partagé (`apps/shared/content/` : `players.ts`, `teams.ts`).
