# Cards

Les cartes que le joueur tient, joue et crée, vues du client : la main
répliquée, la sélection, l'aperçu de pose, le créateur de carte et les
commandes qui partent vers le serveur.

Le client n'a aucune règle de carte. Le contenu (définitions, pouvoirs, coût,
brouillon de carte créée) est dans `apps/shared/content/cards/`, que le
client lit tel quel (`@/shared/content/cards/...`). Ce qu'une commande a
le droit de faire se décide dans le moteur du serveur
(`apps/server/src/engine/commands/` : `playCard.ts`, `createCard.ts`,
`setCardRules.ts`, `giveCard.ts`, `removeCard.ts` ; voir `apps/server/README.md`).

## Portes

| Fichier   | Porte                                                                 |
| --------- | --------------------------------------------------------------------- |
| `main.ts` | `installCardsState(runtime, options)`, `registerCardsClient(runtime)` |
| `view.ts` | `registerCardsView(runtime)`, `registerCardCreatorView(runtime)`      |

Dans ce document, un chemin relatif part de ce dossier ; les autres sont
donnés depuis la racine du dépôt.

L'affichage Pixi de la feature est dans `apps/game/code/Cards/` : `view.ts`,
`Rendering/`, les `*Render.system.ts` et les `*View.resource.ts` cités ici se
lisent depuis ce dossier-là. Tout le reste tourne sans affichage, et sert tel
quel à un autre affichage.

## Ce que la feature possède

État de la partie, répliqué. Son seul écrivain est `net.replication-apply`
(`apps/client/code/Net/Systems/ReplicationApply.system.ts`), par le port de
réplication de Cards (`Storage/CardReplication.ts`) :

| État                    | Rôle                                                                                     | Écrit par                                             |
| ----------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `CardHandComponentType` | main d'un joueur : ses cartes, et celles qu'il a créées pendant la partie (`ownCardIds`) | `applyCards`                                          |
| `CardRulesResource`     | règles de partie (coûts désactivés ou non)                                               | `applyCards`                                          |
| `CardCatalogResource`   | cartes et familles jouables, résolues                                                    | `installCardsState`, puis `applyCreatedCards`         |
| `CreatedCardsResource`  | brouillons des cartes créées reçues depuis le lancement                                  | `applyCreatedCards`                                   |
| `CardFacts`             | ce que le serveur vient de décider ; vit une frame                                       | `net.replication-apply`, depuis les faits de la trame |

Une main est privée : le client ne reçoit que celle de son joueur
(`apps/client/code/Net/Utilities/MatchFrames.ts`).

État du joueur local, sans aucune autorité :

| État                                                               | Rôle                                     | Écrivain                                                                  |
| ------------------------------------------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------- |
| `CardCommandQueueResource`                                         | demandes en attente d'envoi              | qui demande (entrées de Cards, DevTools) ; vidée par `net.command-uplink` |
| `CardSelectionResource`                                            | carte choisie, case visée                | `cards.selection-input`, `cards.selection-reset`                          |
| `PlacementAimResource` (contrat hébergé par Core)                  | une carte est sélectionnée (`armed`)     | personne : elle lit `CardSelectionResource`                               |
| `CardCreatorResource`                                              | brouillon du créateur de carte           | `cards.creator-input`                                                     |
| `CardUiEvents`                                                     | intentions des widgets (`CardIntentMap`) | l'interface ; lues par les systèmes d'entrée                              |
| `CardsViewResource`, `CardCreatorViewResource` (dans `Rendering/`) | poignées Pixi                            | `cards.render`, `cards.creator-render`                                    |

Une carte (`apps/shared/content/cards/Card.ts`) est immuable une fois
résolue : motif, texte et coût sont fixés à la construction du catalogue. Le
coût n'est jamais déclaré : il se calcule depuis le contenu
(`apps/shared/content/cards/CardCost.ts`).

Le catalogue est celui de la grille de la partie (`CardCatalog.gridKind`) :
une définition a un motif par type de grille (`patterns`), le catalogue ne
résout que celui de sa grille et laisse de côté une carte qui n'en a pas. Le
motif d'une carte et la grille du créateur se dessinent avec l'affichage de
cette grille (`createMapDisplay`, `apps/client/code/Core/Display/`) : cases
carrées ou hexagonales. Un motif se pose comme il est dessiné : ni une carte
ni une cellule n'a de sens.

## Commandes

Toute demande passe par `CardCommandQueueResource`. Une commande
(`CardCommand`, `Resources/CardCommandQueue.resource.ts`) est une donnée
sérialisable : identifiants et coordonnées, rien de calculé par l'émetteur.

| Commande       | Données                                     | Déposée par                                                         | Ce que le serveur relit lui-même                                       |
| -------------- | ------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `play-card`    | `playerId`, `cardId`, `origin`              | `cards.play-input`                                                  | la main, le motif, le coût, l'équipe du joueur                         |
| `create-card`  | `playerId`, `cells`, `editedCardId`, `save` | `cards.creator-input`                                               | la validité du dessin, son coût, si la carte modifiée se remplace      |
| `discard-card` | `playerId`, `cardId`                        | `cards.creator-input`                                               | si la carte a été créée pendant la partie                              |
| `set-rules`    | `rules`                                     | DevTools (`apps/client/code/DevTools/Systems/DevUIInput.system.ts`) | —                                                                      |
| `give-card`    | `playerId`, `cardId`, `capacity`            | DevTools (même système)                                             | si c'est une carte behavior, et si une carte peut avoir cette capacité |
| `remove-card`  | `playerId`, `cardId`                        | DevTools (même système)                                             | si la carte est en main, et si c'est une carte behavior                |

`net.command-uplink` (`apps/client/code/Net/Systems/CommandUplink.system.ts`)
vide la file à chaque frame ; la session
(`apps/client/code/Lobby/Sessions/MatchSession.ts`) fait de chaque commande un
message (`playCard`, `createCard`, `discardCard`, `setCardRules`, `giveCard`,
`removeCard`, table dans `apps/shared/contracts/messages.ts`).

Le serveur répond à l'émetteur seul (`cardPlayed`, `cardCreated`,
`cardSaved`, `commandRejected`, dans `apps/shared/contracts/events.ts`). La session en
fait des faits, joints à la trame suivante et republiés dans `CardFacts` :

| Fait                    | Données                        | Lu par         |
| ----------------------- | ------------------------------ | -------------- |
| `card:played`           | `playerId`, `cardId`           | `cards.render` |
| `card:play-rejected`    | `playerId`, `cardId`, `reason` | `cards.render` |
| `card:created`          | `playerId`, `cardId`           | personne       |
| `card:create-rejected`  | `playerId`, `reason`           | `cards.render` |
| `card:saved`            | `playerId`, `cardId`, `result` | `cards.render` |
| `card:discard-rejected` | `playerId`, `cardId`, `reason` | `cards.render` |

`reason` est le code de refus du serveur (`ErrorCode`,
`apps/shared/contracts/errors.ts`).

### Jouer une carte

`cards.play-input` ne vérifie ni la main ni le coût : il dit qui joue, quelle
carte, où et dans quel sens. La case visée est celle du clic, trouvée par la
visée de Map (`MapPickingResource`) : la pose ne sait pas comment la carte
est projetée à l'écran.

Le clic de pose est aussi celui qui désigne une case à la caméra en orbite
de Map. `PlacementAimResource`
(`apps/client/code/Core/Contracts/Placement.contract.ts`), que
`registerCardsClient` installe, les départage sans que Map connaisse Cards :
c'est une vue en lecture de la sélection, `armed` tant qu'une carte est
sélectionnée, et le clic est alors pour elle.

L'aperçu affiché et la pose du serveur partent de la même projection,
`projectCard` (`apps/shared/content/cards/CardPlacement.ts`, réexportée
par `Utilities/CardPlacement.ts`) : ce qui est montré est ce qui sera posé.

Un refus du joueur local (pose, création, retrait) s'affiche au-dessus de sa
main pendant `PLAY_NOTICE_DURATION_MS`, un message par code
(`describePlayRejection`, `Utilities/presentPlayRejection.ts`) ; une pose
réussie l'efface. Le sort d'une carte qu'il a demandé de garder s'y affiche
aussi (`describeCardSave`, `Utilities/presentCardSave.ts`), comme le nom de la
carte qu'il vient de gagner en ramassant un pickup (fait `card:looted`). Le choix du
message et sa durée sont les mêmes pour tout affichage : `advancePlayNotice`
(`Utilities/PlayNotice.ts`) les tient dans un `PlayNoticeTimer` que la vue
garde, et dit quand redessiner.

Une carte de loot (`CardViewData.loot`) se gagne sur la carte et n'entre dans
aucun deck ; à usage unique (`consumable`), elle quitte la main une fois jouée.
Le serveur décide des deux, la vue ne fait que le montrer.

C'est une carte behavior (`CardViewData.graft`) : elle ne pose rien, elle donne
son pouvoir aux cellules vivantes des familles qu'elle annonce. Son aperçu de
pose porte ce pouvoir (`PlacementPreview.graft`) et sa portée (`graftRange`) :
l'affichage montre la zone, pas des cellules. Le créateur ne sait pas la
redessiner.

Sa **capacité** (`Card.capacity`, 1 par défaut) étend cette zone : la case
visée seule à 1, ses voisines aussi à 2, jusqu'à deux cases de distance à 3.
Elle multiplie son prix. En main, une telle carte est un exemplaire : son
identifiant dit la carte du jeu, la capacité et un numéro
(`apps/shared/content/cards/CardCopy.ts`), et le catalogue l'en refait. Une main
peut donc tenir deux fois la même. Ses textes sont ceux de son modèle
(`Card.modelId`).

Les cartes de la main à montrer, avec ce que le joueur peut en faire
(`editable`, `own`), sont lues par `handCards` (`Utilities/HandCards.ts`).

### Créer une carte

`CardCreatorResource` tient le brouillon. Ses défauts et son coût se
calculent avec `customCardIssues` et `customCardCost`
(`apps/shared/content/cards/CustomCard.ts`), que le serveur applique à
son tour : `cards.creator-input` n'envoie qu'un dessin sans défaut. La
commande ne porte que les cellules ; l'identifiant et le coût viennent du
serveur.

Le créateur dessine sur les cases de la partie, et propose les pouvoirs tels
qu'ils sont écrits pour elles (`CardCreatorViewData.gridKind`). Un dessin
vaut pour ce type de grille : une carte gardée en a un par type de grille,
et une partie ne joue que celui de la sienne.

Une carte créée ne vit que dans sa partie. L'interrupteur « Save » du
créateur demande de la garder aussi dans « Your cards » (`save`) ; éteint à
chaque ouverture.

### Modifier ou retirer une carte de la main

Chaque carte de la main porte des repères dans son pied (`CardMarks`,
`Rendering/Card.renderer.ts`) :

| Repère   | Sur quelle carte                                         | Clic                                                   |
| -------- | -------------------------------------------------------- | ------------------------------------------------------ |
| crayon   | celle que le créateur sait redessiner (`cardDraftCells`) | `card-creator:edit` : ouvre le créateur sur son dessin |
| cadenas  | celle avec laquelle le joueur est entré                  | aucun : elle ne se remplace ni ne se retire            |
| poubelle | celle qu'il a créée pendant la partie                    | `card:discard` → commande `discard-card`               |

Le créateur ouvert sur une carte (`CardCreator.editedCard`) envoie son
identifiant avec le dessin (`editedCardId`). Le serveur décide : une carte
créée pendant la partie est remplacée à sa place dans la main, sous son nom
(bouton « Replace ») ; une carte verrouillée reste, et la nouvelle en est une
copie (bouton « Create »). Retirer une carte ne touche qu'à la main de cette
partie : ce que « Your cards » garde y reste.

La carte acceptée revient par la trame, sous forme de brouillon :
`applyCreatedCards` la refait avec `createCustomCard`, l'ajoute au catalogue
et à `CreatedCardsResource`, avant que `applyCards` n'aligne la main qui la
cite.

### Textes

Cards n'écrit aucune phrase : ses modèles de vue (`CardViewData`,
`CardCreatorViewData`, `CardSaveNotice`) et `describePlayRejection` rendent
des `Message` (`apps/client/code/Core/I18n/Message.ts`), que chaque affichage
traduit avec `translate`. Un texte absent vaut `null` (règle ou ambiance
d'une carte, rappel et aide du créateur).

| Texte                                                        | Message                                                                                  |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| refus, sauvegarde, titres, aides et boutons                  | clé de l'espace `cards` (`apps/client/code/Core/I18n/locales/en/cards.locales.en.json`)  |
| nom, règle, ambiance et repères du motif d'une carte         | contenu : `cards.<cardId>.label`, `.rulesText`, `.flavorText`, `.patternAnnotations.<n>` |
| nom d'une famille, d'une essence ; nom et effet d'un pouvoir | contenu : `families.<id>.label`, `essences.<id>.name`, `powers.<id>.label`, `.rulesText` |
| nom d'une carte créée par un joueur                          | donnée, affichée telle quelle (`describeCardLabel`, `Utilities/presentCard.ts`)          |

Une carte est du jeu si `CARD_DEFINITIONS`
(`apps/shared/content/cards/Card.catalog.ts`) la déclare ; toute autre a été
créée par un joueur. Sans traduction, un texte du contenu s'affiche tel que le
contenu l'écrit. Le repère d'une lettre d'un pouvoir (`glyph`) ne se traduit
pas.

Un pouvoir se montre aussi par l'icône et la couleur de son comportement
(`PowerMarkView`, `Utilities/presentPowerMarks.ts`) : sur chaque case du
motif d'une carte, dans sa légende (`CardViewData.powerLegend`) et dans le
créateur. À l'affichage de choisir entre l'icône et la lettre.

## API publique

`main.ts` :

| Export                                                                 | Usage                                                                                     |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `installCardsState(runtime, options)`                                  | catalogue, mains, règles, file de commandes, faits ; après Plants et Player               |
| `registerCardsClient(runtime)`                                         | sélection, créateur, intentions et systèmes d'entrée ; après `installCardsState`          |
| `CardCommandQueueResource`, `CardCommand`                              | déposer une demande ; Net la vide                                                         |
| `CardFacts`, `CardFactMap`                                             | réagir à ce que le serveur a décidé                                                       |
| `CardRulesResource`, `CardRules`                                       | lire les règles de partie                                                                 |
| `CardCatalogResource`, `CardHandComponentType`, `CreatedCardsResource` | lire le catalogue et les mains ; Net les déclare en écriture                              |
| `applyCards`, `applyCreatedCards`, `CardsReplica`                      | port de réplication, appelé par `applyFrame` (`apps/client/code/Net/Storage/Snapshot.ts`) |
| `CardSelectionResource`, `CardCreatorResource`                         | lire l'état d'interface                                                                   |
| `CardUiEvents`, `CardIntentMap`                                        | émettre une intention d'interface                                                         |
| `describeCardLabel(cardId, label)`                                     | nommer une carte : contenu à traduire, ou donnée d'un joueur (voir Textes)                |

`view.ts` :

| Export                             | Usage                                                                                           |
| ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| `registerCardsView(runtime)`       | main du joueur actif, aperçu de pose sur le calque de Map, `cards.render` ; après la vue de Map |
| `registerCardCreatorView(runtime)` | modale du créateur, `cards.creator-render` ; après toutes les autres vues, qu'elle recouvre     |

## Systèmes et ordre

| Système                 | Phase                                | Rôle                                                                       |
| ----------------------- | ------------------------------------ | -------------------------------------------------------------------------- |
| `cards.selection-input` | Input, après `map.hover-input`       | carte choisie, case visée                                                  |
| `cards.play-input`      | Input, après `cards.selection-input` | clic sur la carte → commande `play-card`                                   |
| `cards.creator-input`   | Input                                | brouillon ; validation → commande `create-card` ; retrait → `discard-card` |
| `cards.selection-reset` | PostSimulation                       | carte vidée (`map:cleared`) → plus de sélection                            |
| `cards.render`          | Render (vue)                         | main et ses repères, aperçu, refus, sauvegarde                             |
| `cards.creator-render`  | Render (vue)                         | modale du créateur                                                         |

Seules les cartes en main du joueur actif se choisissent ; une carte qui
n'est plus dans cette main n'est plus sélectionnée.

L'ordre des systèmes hors affichage est fixé par
`apps/tests/App/FrameContract.test.ts`.

## Changements structurels

Aucun en cours de partie. `installCardsState` donne une main à l'entité de
chaque joueur ; `applyCards` en remplace ensuite la liste, seulement si elle
diffère, et avance sa révision. Cards ne crée aucune cellule : celles d'une
carte jouée arrivent par le port de réplication de Map.

## Dépendances

Core (ECS, contrôles, calques, contrats des joueurs et des cellules dans
`apps/client/code/Core/Contracts/`), Plants (essences et formes de naissance,
pour résoudre le catalogue), Map (survol, visée, viewport, calque d'aperçu, fait
`map:cleared`, intention `map:clear` du bouton qui vide la carte), et le
contenu partagé (`apps/shared/content/cards/`,
`apps/shared/contracts/errors.ts`). Les joueurs se lisent par le contrat
de Core, sans importer Player.

## Autorité

Le client n'envoie que des commandes. Ni coût, ni équipe, ni possession n'y
figurent, et le `playerId` d'une commande ne voyage pas : il sert à la
session pour rattacher la réponse du serveur à sa demande. Le serveur
(`apps/server/src/rooms/MatchRoom.ts`) lit le joueur dans le compte de la
connexion, n'accepte `set-rules`, `give-card` et `remove-card` que d'un serveur de développement
(`NOT_ALLOWED` sinon) et laisse le moteur décider du reste.
