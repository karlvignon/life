# Player

Joueurs, équipes et stamina. Une entité par joueur ; les composants et les
ressources lus par les autres features sont déclarés dans
`Core/Contracts/Player.contract.ts`.

## Ce que la feature possède

| État                               | Rôle                                      | Écrivain                                     |
| ---------------------------------- | ----------------------------------------- | -------------------------------------------- |
| `PlayerIdentity`, `TeamMembership` | qui est le joueur, dans quelle équipe     | personne après la création                   |
| `Stamina`                          | réserve dépensée pour jouer               | `player.stamina-recovery` et `StaminaLedger` |
| `PlayerIndexResource`              | `playerId → EntityId`                     | personne après la création                   |
| `TeamCatalogResource`              | équipes de la partie                      | personne après la création                   |
| `SelectedPlayerResource`           | joueur local actif (état d'entrée client) | `player.selection`                           |
| `PlayerBalanceResource` (privée)   | vitesse de récupération                   | fixée au lancement                           |
| `PlayerUiEvents`                   | intention `player:select`                 | l'interface ; lue par `player.selection`     |

Les valeurs d'équilibrage sont dans `Definitions/PlayerBalance.ts` : stamina
maximale par défaut (la réserve démarre pleine) et récupération par seconde.

## API publique (`main.ts`)

| Export                                 | Usage                                                    |
| -------------------------------------- | -------------------------------------------------------- |
| `registerPlayerFeature(runtime, opts)` | effectif, équipes, équilibrage, systèmes                 |
| `StaminaLedgerResource`                | `canSpend` / `spend` : seul chemin de dépense de stamina |
| `PlayerUiEvents`                       | file d'intentions de l'interface                         |

`view.ts` enregistre le HUD (`registerPlayerHud`).

## Dépenser de la stamina

Une feature qui fait payer une action passe par `StaminaLedgerResource` et la
déclare en écriture ; elle ne touche jamais `StaminaComponentType`.

- `canSpend(world, playerId, cost)` répond sans rien modifier.
- `spend(world, commands, playerId, cost)` débite tout de suite, pour que la
  dépense suivante de la même phase voie le nouveau solde, et inscrit son
  remboursement dans le `CommandBuffer` : si la phase échoue, la stamina
  revient.
- Les deux reçoivent des données de commande : joueur inconnu, coût négatif ou
  non fini sont des refus (`false`), jamais des exceptions.

## Systèmes et ordre

| Système                   | Phase                         | Quand                                |
| ------------------------- | ----------------------------- | ------------------------------------ |
| `player.selection`        | Input                         | à chaque frame, s'il y a une demande |
| `player.stamina-recovery` | PreSimulation, étape `Upkeep` | à chaque frame, au temps réel écoulé |

La récupération suit le temps réel, pas la vitesse de simulation : elle passe
avant l'étape `Commands`, donc une action jouée dans la frame voit la stamina
à jour.

## Changements structurels

Aucun en cours de partie. Les entités des joueurs sont créées à
l'enregistrement par `Storage/PlayerRoster.ts`, qui valide tout l'effectif
avant de créer la première.

## Dépendances

Core seulement.

## Prêt pour l'autorité

Une commande porte son `playerId`. `SelectedPlayerResource` ne sert qu'à
savoir quel joueur local tient la souris : aucun système de simulation n'en
déduit l'auteur d'une action.
