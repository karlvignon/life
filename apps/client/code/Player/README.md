# Player

Joueurs, équipes et stamina, tels que le client les réplique : une entité
par joueur, le joueur local actif, et le HUD (sélecteur de joueur, jauge de
stamina). Les composants et les ressources lus par les autres features sont
déclarés dans `apps/client/code/Core/Contracts/Player.contract.ts`.

Le client n'a aucune règle de stamina. La dépense et la récupération sont
dans le moteur du serveur : `apps/server/src/engine/player/stamina.ts` et
`apps/server/src/engine/systems/stamina.system.ts` (voir
`apps/server/README.md`). Les valeurs d'équilibrage sont dans
`apps/shared/content/playerBalance.ts`.

## Portes

| Fichier   | Porte                                                                          |
| --------- | ------------------------------------------------------------------------------ |
| `main.ts` | `installPlayerState(runtime, config)`, `registerPlayerClient(runtime, config)` |
| `view.ts` | `registerPlayerHud(runtime)`                                                   |

Dans ce document, un chemin relatif part de ce dossier ; les autres sont
donnés depuis la racine du dépôt.

L'affichage Pixi de la feature est dans `apps/game/code/Player/` : `view.ts`,
`Rendering/`, les `*Render.system.ts` et les `*View.resource.ts` cités ici se
lisent depuis ce dossier-là. Tout le reste tourne sans affichage, et sert tel
quel à un autre affichage.

## Ce que la feature possède

| État                                                            | Rôle                                      | Écrivain                                                |
| --------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------- |
| `PlayerIdentityComponentType`, `TeamMembershipComponentType`    | qui est le joueur, dans quelle équipe     | personne après la création                              |
| `StaminaComponentType`                                          | réserve dépensée pour jouer               | `net.replication-apply`, par `applyPlayers`             |
| `PlayerIndexResource`                                           | `playerId → EntityId`                     | personne après la création                              |
| `TeamCatalogResource`                                           | équipes de la partie                      | personne après la création                              |
| `ControlledPlayersResource`                                     | joueurs que ce client peut incarner       | fixée à l'enregistrement (reçue du serveur à l'arrivée) |
| `SelectedPlayerResource`                                        | joueur local actif (état d'entrée client) | `player.selection`                                      |
| `PlayerUiEvents`                                                | intention `player:select`                 | l'interface ; lue par `player.selection`                |
| `PlayerHudViewResource` (`Resources/PlayerHudView.resource.ts`) | poignées Pixi du HUD                      | `player.hud-render`                                     |

Seule la stamina courante se réplique (`Storage/PlayerReplication.ts`), par
`net.replication-apply`
(`apps/client/code/Net/Systems/ReplicationApply.system.ts`). Identité, équipe
et stamina maximale viennent des règles de la partie, reçues une fois à
l'arrivée (`SessionWelcome`, `apps/client/code/Net/Types/Protocol.type.ts`).

## Effectif

`installPlayerState` monte l'effectif depuis sa configuration
(`PlayerRosterConfig`) :

- `players` donne les joueurs tels quels. C'est le cas en partie : ce sont
  les comptes assis, dans l'ordre des places, lus dans l'état de la room par
  `welcomeOf` (`apps/client/code/Net/Utilities/MatchFrames.ts`).
- Sans `players`, l'effectif se déduit d'une forme (`RosterShape` :
  `teamCount` équipes de `playersPerTeam` joueurs ; deux équipes de deux par
  défaut). `createRoster` (`apps/shared/content/roster.ts`) nomme les
  joueurs `player-1`…`player-N`, dans l'ordre des places, équipe par équipe.
- Les équipes viennent de la forme dans les deux cas, sauf si `teams` les
  donne : d'abord une palette nommée, puis des équipes numérotées
  (`createTeams`, même fichier).

`spawnPlayers` (`Storage/PlayerRoster.ts`) valide tout l'effectif avant de
créer la première entité : identifiant et libellé non vides, pas de doublon,
équipe connue, stamina valide (`createStamina`, `Utilities/Stamina.ts` ; la
réserve démarre pleine si `initialStamina` est absent).

## API publique

`main.ts` :

| Export                                               | Usage                                                                                     |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `installPlayerState(runtime, config)`                | effectif et équipes ; renvoie les joueurs dans l'ordre                                    |
| `registerPlayerClient(runtime, config)`              | joueurs incarnés, joueur sélectionné, `player.selection` ; après `installPlayerState`     |
| `applyPlayers`, `PlayerReplica`                      | port de réplication, appelé par `applyFrame` (`apps/client/code/Net/Storage/Snapshot.ts`) |
| `PlayerUiEvents`                                     | demander un changement de joueur actif                                                    |
| `PlayerConfig`, `PlayerBalanceConfig`, `RosterShape` | types de configuration, repris par `apps/client/code/App/GameRules.ts`                    |
| `PlayerRosterConfig`, `PlayerClientConfig`           | types des configurations des deux portes                                                  |

`view.ts` : `registerPlayerHud(runtime)` enregistre le sélecteur de joueur,
la jauge de stamina et `player.hud-render`. À appeler après
`registerPlayerClient`.

Les joueurs que le sélecteur propose, avec leur équipe, sont lus par
`playerSelectionOptions` (`Utilities/PlayerSelectionOptions.ts`), pour tout
affichage.

## Systèmes et ordre

| Système             | Phase        | Rôle                                                    |
| ------------------- | ------------ | ------------------------------------------------------- |
| `player.selection`  | Input        | change le joueur actif, s'il y a une demande            |
| `player.hud-render` | Render (vue) | sélecteur de joueur et jauge de stamina du joueur actif |

`player.selection` ne passe que sur un joueur que le client peut incarner
(`ControlledPlayersResource`) ; le sélecteur ne propose que ceux-là. Le
premier joueur incarné est sélectionné au lancement.

La jauge glisse vers la stamina reçue au lieu de sauter
(`Rendering/StaminaEasing.ts`) ; au changement de joueur actif, elle se pose
directement sur la sienne.

L'ordre des systèmes hors affichage est fixé par
`apps/tests/App/FrameContract.test.ts`.

## Changements structurels

Aucun en cours de partie. Les entités des joueurs sont créées par
`installPlayerState`.

## Dépendances

Core, et le contenu partagé (`apps/shared/content/` : `roster.ts`,
`playerBalance.ts`, `players.ts`, `teams.ts`).

## Autorité

Le client ne dépense rien : il envoie une commande, et le nouveau solde lui
revient dans la trame. `SelectedPlayerResource` ne sert qu'à savoir quel
joueur local tient la souris. Le serveur ne s'y fie pas : il lit le joueur
d'une commande dans le compte de la connexion
(`apps/server/src/rooms/MatchRoom.ts`).
