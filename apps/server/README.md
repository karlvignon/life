# @life/server

L'autorité du jeu. Il n'y a pas de partie sans ce serveur : il fait tourner
les règles, les clients n'en sont que des répliques.

## Commandes

Depuis la racine du dépôt :

- `npm run dev:server` — serveur de développement, relancé à chaque
  modification (`LIFE_DEV=1`).
- `npm run dev:server:lan` — le même, ouvert au réseau local
  (`LIFE_HOST=0.0.0.0`). Voir « Jouer à deux machines ».
- `npm run build --workspace @life/server` — typage, puis bundle
  `dist/index.js`.
- `npm run start --workspace @life/server` — lance le bundle.
- `npm run db:up` / `npm run db:down` — Postgres du développement
  (`docker-compose.yml`, port 5113 de la boucle locale).
- `npm run db:migrate` — met la base au niveau des tables. Sans
  `DATABASE_URL`, c'est celle du développement.
- `npm run db:generate` — dérive une migration des tables
  (`src/services/db/tables.ts`), après les avoir changées.

Première fois : `npm run db:up && npm run db:migrate`, puis
`npm run dev:server`. Le serveur ne répond à aucune connexion sans sa base :
un joueur a toujours un compte.

## Environnement

Lu à un seul endroit, `src/ServerEnv.ts` (une règle ESLint interdit `process`
ailleurs).

| Variable       | Défaut                                            | Effet                                                                                       |
| -------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `PORT`         | `2567`                                            | port d'écoute                                                                               |
| `LIFE_HOST`    | `127.0.0.1`                                       | interface d'écoute. Par défaut la boucle locale : rien n'entre du réseau. `0.0.0.0` l'ouvre |
| `LIFE_DEV`     | absent                                            | `1` : lobbies configurables par le client, commandes de réglage acceptées                   |
| `DATABASE_URL` | la base de `docker-compose.yml`, en dev seulement | base Postgres des comptes. Obligatoire hors dev                                             |
| `JWT_SECRET`   | un secret connu, en dev seulement                 | signe les jetons de connexion. Obligatoire hors dev, 32 caractères au moins                 |

`DATABASE_URL` posée, `npm test` joue aussi les tests de services sur cette
base ; sans elle ils sont sautés, et rien n'a besoin d'être installé.

## Jouer à deux machines

A héberge, B est sur le même réseau local. Rien n'est ouvert au réseau sans
ces deux commandes, lancées sur A :

1. `npm run dev:server:lan` — le serveur écoute toutes les interfaces
   (`life server listening on 0.0.0.0:2567 (dev)`).
2. `npm run dev:lan` — Vite sert la page au réseau et affiche son adresse
   (`Network: http://<IP de A>:8080/`).

B ouvre cette adresse. La page parle au serveur de la machine qui la sert
(port 2567) : il n'y a rien à régler sur B.

- B passe par l'IP de A, pas par son nom (`machine.local`) : Vite refuse un
  nom d'hôte qu'il ne connaît pas (`server.allowedHosts`).
- Un compte par joueur : une seconde connexion du même compte est refusée.
- Le lobby par défaut a quatre places et ne se lance pas incomplet. À deux,
  A crée un lobby 2 × 1 par le panneau dev, B le rejoint depuis la liste.
  C'est un serveur de développement : B a lui aussi les commandes de réglage.
- Si le pare-feu de A est actif, il doit laisser entrer les ports 2567 et
  8080.

## Ce qu'il contient

L'organisation suit `docs/ARCHITECTURE.md` ; les écarts propres à ce jeu y
sont consignés (section « Application à Life »).

| Dossier         | Rôle                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `index.ts`      | lit l'environnement et écoute                                                                                                                                      |
| `app.config.ts` | déclare le serveur Colyseus : routes de compte, salles                                                                                                             |
| `migrate.ts`    | `npm run db:migrate`                                                                                                                                               |
| `engine/`       | les règles du jeu en TypeScript pur : `GameEngine.step(dtMs, commands)`. Ni Colyseus, ni horloge, ni hasard non semé                                               |
| `rooms/`        | Colyseus : `MatchRoom`, places et politique (`lobby/`), projection du moteur dans le Schema (`sync/`), rythme du pas. Aucune règle de jeu                          |
| `services/`     | ce qui survit aux parties : base Postgres (`db/`), comptes, jetons, cartes créées et decks (`account/`)                                                            |
| `http/`         | routes hors partie : compte (`/auth/register`, `/auth/login`, `/auth/userdata`), collection et deck (`/collection`, `/collection/deck`, `/collection/remove-card`) |

Trois couches de l'architecture ne sont pas ici mais dans `apps/shared`,
parce que le client les lit aussi (`@/shared/...`) :

| Dossier                  | Rôle                                                                                                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/shared/contracts/` | ce que le client et le serveur s'échangent : un message zod par action (`messages/`, table dans `messages.ts`), événements, codes de refus, noms des salles, comptes |
| `apps/shared/content/`   | données de jeu statiques et règles de calcul pures (cartes, essences, comportements, équilibrage, réglages et vue d'un lobby)                                        |
| `apps/shared/schema/`    | `MatchSchema` : l'état qu'un client reçoit (salle, puis partie)                                                                                                      |

Le client n'importe rien de `apps/server`, et le serveur rien de
`apps/client` ni de `apps/game` : ce que les deux lisent est dans
`apps/shared`, qui n'importe aucun des deux.

Deux documents décrivent les règles des plantes, à côté du code qui les
applique : `engine/plants/LIFECYCLE.md` (naissance, croissance, mort) et
`engine/plants/BIRTH_COMPETITION.md` (qui gagne une case disputée).

## Une salle (`rooms/MatchRoom.ts`)

Un « lobby » est une `MatchRoom` : elle attend ses joueurs, puis héberge leur
partie. Le `LobbyRoom` de Colyseus est autre chose : il diffuse en direct la
liste des salles (salle `MATCH_LIST_ROOM`).

| Moment              | Ce qu'elle fait                                                                                                                                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| avant d'entrer      | le jeton du client est vérifié (`rooms/authenticated.ts`) : pas de compte, pas de salle, ni de liste des lobbies                                                                                                                                                               |
| création            | la politique fixe sa configuration (`lobby/LobbyPolicy.ts`) ; une place par joueur de l'effectif (`maxClients`)                                                                                                                                                                |
| entrée d'un client  | en attente : la place demandée (son rang), ou la première libre ; refusé si elle est prise. Le joueur de la partie est le compte : une seconde connexion du même compte est refusée. Le client présent depuis le plus longtemps est l'hôte ; s'il part, le suivant le remplace |
| `takeSeat`          | change de place, avant le lancement                                                                                                                                                                                                                                            |
| `startMatch`        | demandé par l'hôte, refusé à tout autre ou s'il reste une place libre. Le moteur est créé, les joueurs ajoutés dans l'ordre des places, l'état projeté dans le Schema                                                                                                          |
| lancement, suite    | chaque joueur reçoit le deck de son compte, lu à son entrée : sa main de départ, et les cartes créées qu'elle cite. Seulement ce qui se joue sur la grille de la partie (`deckEntry`) ; s'il n'en reste rien, le deck par défaut                                                                                                                                                         |
| lancement, fixtures | la politique tire les cases de départ (`layoutFor`) : un spawn par joueur, les sacred-trees ; le moteur les pose (`placeFixtures`) avant la première projection                                                                                                                |
| partie gagnée       | le moteur se fige : le Schema porte l'équipe gagnante (`winnerTeamId`), chaque commande est refusée avec `MATCH_ENDED`. La salle reste ouverte                                                                                                                                 |
| chaque pas          | les commandes reçues passent au moteur dans l'ordre d'arrivée, puis `syncMatch` reporte dans le Schema ce que le pas a touché                                                                                                                                                  |
| commande de jeu     | un message par action (`playCard`, `createCard`, `discardCard`, `setWaypoint`, `clearMap`…), validé par son Dto : une forme invalide ferme la connexion (4002). Le joueur est celui du compte, jamais lu dans le message                                                                      |
| réponse             | `cardPlayed`, `cardCreated` ou `commandRejected { commandId, code }` au seul émetteur ; `mapCleared` à tous                                                                                                                                                                    |
| carte créée         | sans limite, pour cette partie seulement. Partie d'une carte de sa main (`editedCardId`), elle la remplace si son auteur l'a créée pendant la partie, et s'ajoute en copie sinon. Il ne retire (`discardCard`) que celles qu'il a créées pendant la partie                     |
| carte gardée        | à la demande de son auteur (`save`), après le pas et sans l'attendre ; il reçoit `cardSaved { cardId, result }`. Le dessin est gardé pour la grille de la partie. Le même n'est pas gardé deux fois, et la nouvelle version d'une carte gardée la remplace, pour cette grille seulement                                                               |
| waypoint            | `setWaypoint { position }` pose ou déplace le waypoint de son émetteur, `position: null` le retire : gratuit, à tout moment, sur toute case de la carte. Lui seul le reçoit (`PlayerSchema.waypoint`) |
| commande de réglage | vitesse, règles de cartes, météo forcée : refusée (`NOT_ALLOWED`) hors `LIFE_DEV`                                                                                                                                                                                              |
| connexion perdue    | en attente, la place est rendue ; en partie, elle reste à son compte, et la connexion peut reprendre pendant `RECONNECTION_SECONDS`                                                                                                                                            |
| retour              | le même compte retrouve son joueur, par reconnexion ou en rejoignant la salle depuis la liste ; un autre compte est refusé                                                                                                                                                     |
| plus personne       | la salle se ferme                                                                                                                                                                                                                                                              |

Tout l'état voyage dans le Schema (`apps/shared/schema/MatchSchema.ts`) :
phase, configuration et places, puis horloge, météo, joueurs, cellules,
modificateurs et cartes créées. La main d'un joueur et son waypoint ne sont
visibles que de lui (`StateView`). Phase, configuration et places sont aussi publiées en
métadonnées, pour la liste des lobbies.

Limite connue : une partie en cours dont un joueur est parti n'est pas
verrouillée (son compte doit pouvoir la rejoindre par son identifiant). Un
`joinOrCreate` venu d'un autre compte pourrait la choisir et être refusé au
lieu de créer une salle ; le client du jeu ne s'en sert pas.

## Deck et collection

Un compte garde les cartes qu'il a créées (sa collection, `COLLECTION_SIZE` au
plus) et un deck : les cartes avec lesquelles il commence une partie
(`DECK_SIZE` au plus), prises parmi celles du jeu et les siennes. Les règles
sont dans `apps/shared/content/deck.ts`, que le client lit aussi : valeurs,
validité d'un deck (`deckIssues`), deck par défaut (les cartes
`inStartingHand`).

| Quoi                         | Où                                                               |
| ---------------------------- | ---------------------------------------------------------------- |
| lire sa collection, son deck | `GET /collection`                                                |
| composer son deck            | `POST /collection/deck` `{ cardIds }`                            |
| ne plus garder une carte     | `POST /collection/remove-card` `{ cardId }`                      |
| créer une carte              | en partie seulement (`createCard`) ; gardée si `save` le demande |

Un deck gardé se relit à chaque partie (`resolveDeck`) : une carte supprimée
en sort, et s'il n'en reste aucune c'est le deck par défaut.

Une carte gardée a un dessin par type de grille (`CollectionCard.drawings`) :
chacun est fait dans une partie, pour la grille de cette partie. Une partie
ne reçoit d'un deck que ce qui se joue sur sa grille (`deckEntry`) : les
cartes du jeu qui y ont un motif, et les cartes créées qui y ont un dessin.
Un dessin d'une seule cellule vaut sur toute grille. Les autres cartes
restent dans le deck, pour les parties où elles se jouent ; si aucune ne se
joue, le joueur commence avec le deck par défaut.

## Déroulement d'une partie

Une partie commence avec ses fixtures posées
(`apps/shared/content/fixtures.ts`) :

- un **spawn** par joueur, à lui : sa portée de semis accueille ses premières
  cartes. La carte Spawn reste au catalogue mais n'est plus donnée ;
- des **sacred-trees** (`sacredTreeCount`), à personne (`NEUTRAL_PLAYER_ID`),
  protégés des dégâts comme un spawn.

Leurs cases viennent de fonctions de placement injectées par le lobby :
`fixtureSetupOf(config)` (`apps/shared/content/lobbyConfig.ts`) en donne une
par type de fixture (`FixturePlacement`,
`apps/shared/content/matchLayout.ts`). Une fonction reçoit ce qu'il lui faut
pour choisir (`PlacementRequest` : combien, la grille, les cases déjà prises,
l'aléa) ; la carte s'y ajoutera. Le moteur ne tire aucun aléa : il reçoit des
positions (`MatchLayout`). Deux placements existent : `scatterPlacement` (des
cases tirées au hasard, celui d'un lobby sans preset) et `fixedPlacement` (des
cases écrites d'avance, celui d'un preset).

Un sacred-tree se **capture**. Son comportement `cell.capturable` porte sa
condition (`surrounded` : ses huit voisines à un même joueur pendant
`SACRED_TREE_CAPTURE_CYCLES` cycles de suite) et ce que la capture lui
accorde (`grants` : une portée de semis de `SACRED_TREE_SEED_RANGE`, et un
point par `cell.score`). Un arbre capturé se recapture : propriétaire,
portée et point passent au nouveau joueur.

L'équipe dont les joueurs tiennent `sacredTreesToWin` sacred-trees gagne.
Systèmes : `engine/systems/capture.system.ts`, `score.system.ts`,
`victory.system.ts`, après le cycle de vie.

## Ajouter un réglage de lobby

1. Une ligne dans `LOBBY_CONFIG_FIELDS`
   (`apps/shared/content/lobbyConfig.ts`) : libellé, bornes, défaut, pas.
2. Sa traduction en règle de partie dans `matchSettingsOf`, au même endroit.

Le serveur le valide (`resolveLobbyConfig` relit chaque champ et le borne),
le Schema le transporte (une table clé → nombre) et le formulaire dev
l'affiche dans son onglet « Custom », sans autre changement.

## Presets de lobby

Un preset (`LobbyPreset`, `apps/shared/content/lobbyPresets/`) crée un lobby
tout fait : ses réglages (`settings`, le défaut pour ceux qu'il ne dit pas) et
les cases de ses fixtures (`fixtures`). Le réglage `preset` d'un lobby le
choisit : 0 pour aucun (le lobby suit ses propres réglages, l'onglet
« Custom » du formulaire dev), n pour le n-ième de `LOBBY_PRESETS`. Un preset
décide le lobby en entier : `resolveLobbyConfig` ignore les autres réglages
demandés avec lui, et `fixtureSetupOf` rend ses fixtures. Comme tout réglage,
il n'est accordé que par un serveur de dev.

| Preset | Carte    | Joueurs | Spawns             | Sacred-trees            |
| ------ | -------- | ------- | ------------------ | ----------------------- |
| Race   | 30 × 100 | 2 × 1   | (10, 10), (20, 10) | (15, 90), 1 pour gagner |

Ajouter un preset :

1. Un fichier `apps/shared/content/lobbyPresets/<nom>.preset.ts`. Pour une
   carte dessinée à la main, `fixedMapPreset` suffit : taille, cases des
   spawns (dans l'ordre des places), cases des sacred-trees ; il en déduit les
   équipes et le nombre d'arbres. Un preset d'une autre nature écrit son
   `LobbyPreset` lui-même, avec ses propres `FixturePlacement`.
2. Sa ligne **à la fin** de `LOBBY_PRESETS` (`lobbyPresets.ts`) : le réglage
   `preset` est un rang dans cette liste.

Le formulaire dev en tire un onglet, sans option, et
`lobbyPresets.test.ts` vérifie chaque preset de la liste (réglages dans
leurs bornes, fixtures posables sur sa carte).

## Ajouter une action de joueur

1. Son Dto dans `apps/shared/contracts/messages/<action>.message.ts`, et sa
   ligne dans `apps/shared/contracts/messages.ts`.
2. Sa commande dans `engine/commands/<action>.ts` : vérifier, puis modifier.
3. Ses refus dans `apps/shared/contracts/errors.ts`, son événement dans
   `apps/shared/contracts/events.ts` s'il y en a un.
4. Son branchement dans `rooms/MatchRoom.ts`.

## Tests

- `apps/shared/content/`, `apps/shared/contracts/`, `engine/`,
  `rooms/lobby/`, `ServerEnv.test.ts` : purs, sans réseau.
- `engine/Testing/reference.test.ts` : quatre parties scriptées rejouées pas
  à pas et comparées à leur trace enregistrée (`engine/Testing/reference/`).
  Une trace qui change est un changement de règle : s'il est voulu,
  `npm run engine:record` les réenregistre, et le diff des fichiers se relit
  comme le reste.
- `rooms/sync/match.sync.test.ts` : encode puis décode le Schema comme le
  ferait un client.
- `rooms/MatchRoom.test.ts` : un vrai serveur sur un port libre
  (`rooms/Testing/testServer.ts`), des comptes en mémoire et des clients
  `@colyseus/sdk`.
- `services/` : chaque gardien (comptes, cartes, decks) passe la même suite
  en mémoire et, si `DATABASE_URL` est posée, sur le vrai Postgres.
- `http/` : un vrai serveur, appelé par `fetch`.
- Client et serveur ensemble : `apps/tests`.
