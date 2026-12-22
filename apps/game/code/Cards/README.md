# Cards

Les cartes que les joueurs tiennent, jouent et créent. Le contenu (définitions,
pouvoirs, coût, brouillon de carte créée) est dans `apps/shared/cards`, sans
dépendance au client : un serveur le relit tel quel.

## Ce que la feature possède

Simulation :

| État                       | Rôle                                         | Écrivain                                 |
| -------------------------- | -------------------------------------------- | ---------------------------------------- |
| `CardHandComponentType`    | main d'un joueur : des identifiants de carte | `cards.commands`                         |
| `CardCatalogResource`      | cartes et familles jouables, résolues        | `cards.commands` (carte créée)           |
| `CardRulesResource`        | règles de partie (coûts désactivés ou non)   | `cards.commands` (`set-rules`)           |
| `CardCommandQueueResource` | demandes en attente                          | qui demande ; vidée par `cards.commands` |
| `CardFacts`                | ce que Cards vient de décider                | `cards.commands`                         |

État d'interface du joueur local (n'a aucune autorité) :
`CardSelectionResource` (carte choisie, orientation, case visée),
`CardCreatorResource` (brouillon en cours), `CardUiEvents` (intentions des
widgets). Les poignées Pixi sont dans `Rendering/`.

Une carte (`Definitions/Card`) est immuable une fois résolue : motif, texte
et coût sont fixés à la construction du catalogue. Le coût n'est jamais
déclaré : il se calcule depuis le contenu (`shared/cards/CardCost`).

## Commandes

Toute demande passe par `CardCommandQueueResource`. Une commande est une
donnée sérialisable : identifiants et coordonnées, rien de calculé par
l'émetteur.

| Commande      | Données                                    | Ce que Cards relit elle-même                         |
| ------------- | ------------------------------------------ | ---------------------------------------------------- |
| `play-card`   | `playerId`, `cardId`, `origin`, `rotation` | la main, le motif, le coût, l'équipe du joueur       |
| `create-card` | `playerId`, `cells`                        | la validité du dessin, son coût ; elle attribue l'id |
| `set-rules`   | `rules`                                    | —                                                    |

`cards.commands` les applique dans leur ordre d'arrivée et conclut chacune
par un fait : `card:played`, `card:play-rejected { reason }`,
`card:created`, `card:create-rejected { reason }`.

### Jouer une carte

Un seul système, un seul `CommandBuffer`, trois propriétaires :

1. la commande est-elle bien formée ? (`invalid-command`)
2. le joueur existe-t-il, a-t-il cette carte en main ? (`unknown-player`,
   `not-in-hand`, `unknown-card`)
3. la pose est-elle permise ? `validateSeeding` de Map (ses refus tels quels)
4. le joueur peut-il payer le coût du catalogue ? `StaminaLedger` de Player
   (`insufficient-stamina`)
5. `placeCells` (Map revalide), débit, retrait d'une carte à usage unique.

Le refus de pose passe avant le paiement : le joueur apprend d'abord pourquoi
le motif ne tient pas. Cellules, débit et retrait de la carte valent
ensemble, ou s'annulent ensemble si la phase échoue. La carte à usage unique
quitte la main tout de suite : un second clic de la même frame est refusé.

L'aperçu affiché et la pose partent de la même projection
(`Utilities/CardPlacement`) : ce qui est montré est ce qui sera posé.

## API publique (`main.ts`)

| Export                                    | Usage                              |
| ----------------------------------------- | ---------------------------------- |
| `registerCardsFeature(runtime, opts)`     | catalogue, mains, règles, systèmes |
| `CardCommandQueueResource`, `CardCommand` | déposer une demande                |
| `CardFacts`, `CardPlayRejection`          | réagir à ce qui a été décidé       |
| `CardRulesResource`, `CardRules`          | lire les règles de partie          |
| `CardUiEvents`                            | intentions de l'interface          |
| `CARDS_SYSTEMS`                           | noms de systèmes                   |

`view.ts` : `registerCardsView`, `registerCardCreatorView`.

## Systèmes et ordre

| Système                                | Phase                                              | Rôle                                            |
| -------------------------------------- | -------------------------------------------------- | ----------------------------------------------- |
| `cards.selection-input`                | Input, après `map.hover-input`                     | carte choisie, orientation, case visée          |
| `cards.play-input`                     | Input, après la sélection                          | clic sur la carte → commande `play-card`        |
| `cards.creator-input`                  | Input                                              | brouillon ; validation → commande `create-card` |
| `cards.commands`                       | PreSimulation, étape `Commands`, avant `map.clear` | applique les commandes                          |
| `cards.selection-reset`                | PostSimulation                                     | carte vidée → plus de sélection                 |
| `cards.render`, `cards.creator-render` | Render (vue)                                       | main, aperçu, refus de pose, modale             |

Un refus de pose du joueur local s'affiche au-dessus de sa main pendant
`PLAY_NOTICE_DURATION_MS`.

## Changements structurels

Aucun composant ajouté ou retiré en cours de partie : la main est remplacée
en place, par mutation enregistrée dans le `CommandBuffer`. Les cellules
naissent par `placeCells`.

## Dépendances

Core, Plants (essences, comportements), Map (pose, survol), Player (joueurs,
stamina), Attributes (façade de lecture, pour la portée de semis).

## Prêt pour l'autorité

Le client n'envoie que `play-card` et `create-card`. Ni coût, ni équipe, ni
possession ne voyagent dans une commande ; `SelectedPlayerResource` ne sert
qu'à remplir `playerId` côté client. Brancher un transport revient à faire
arriver ces commandes dans la file et à diffuser les faits.
