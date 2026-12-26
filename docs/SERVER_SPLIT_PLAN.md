# Plan : séparation game / server / shared, et lobbies

> **Remplacé le 26 décembre 2026.** Ce plan a été exécuté, puis dépassé : le serveur suit maintenant `docs/ARCHITECTURE.md` (moteur en TypeScript pur dans `apps/server/src/engine`, état dans le Schema Colyseus, comptes). `apps/shared` n'existe plus, ni `GameHost`, `GameRoom` et les trames `frame`. Gardé pour l'historique des décisions.

## Contexte

Aujourd'hui tout le jeu vit dans `apps/game/code` : les 39 systèmes, l'hôte de partie (`App/GameHost.ts`) et le client (`App/GameClient.ts`). Le côté d'un système est donné par une étiquette `side = "authority" | "client"`, filtrée par `RuntimeRole`. `apps/server` est une coquille Colyseus de 21 lignes qui n'importe rien.

Tu as décidé que le jeu tourne obligatoirement avec un serveur, et que le dossier doit dire de quel côté tourne un fichier. Ce plan range donc le code dans trois paquets, puis branche le client au serveur par un lobby simple.

**Décisions prises**

1. Pas de partie sans serveur. L'autorité ne tourne jamais dans le navigateur.
2. Règles et systèmes d'autorité dans `apps/server`, entrées et affichage dans `apps/game`, ce que les deux lisent dans `apps/shared`. Les étiquettes `side` et `RuntimeRole` disparaissent.
3. 1 client = 1 joueur. Le nombre d'équipes et de joueurs par équipe est une donnée de configuration.
4. La partie démarre quand la salle est pleine **et que son hôte la lance** (décision du 23 décembre 2026 : elle démarrait d'abord toute seule). Seul l'hôte peut lancer, et la partie démarre pour toute la salle à la fois. Avant, un écran d'attente affiche les participants.
5. En dev : le serveur n'écoute que sur la machine locale, et un panneau dev crée un lobby avec la configuration voulue.
6. Lobby minimal aujourd'hui (première salle disponible, sinon création), mais derrière des interfaces qui accueilleront un vrai système.

**Vocabulaire.** Ton « lobby » est une *salle* Colyseus (`GameRoom`) : elle attend ses joueurs, puis héberge la partie. Le `LobbyRoom` de Colyseus est autre chose : une liste en direct des salles, prévue pour plus tard.

## Point de départ

- L'arbre a 67 fichiers non commités, dont le travail de la session qui pose les étiquettes. **Cette session doit être arrêtée avant le lot 0** : elle touche les mêmes fichiers.
- Ce travail est repris, pas jeté : `GameHost`, `GameClient`, `GameSession`, le protocole `Net/` (commandes validées, trames, état complet) et la réplication par feature sont la bonne base. Seul leur emplacement change.
- `apps/game/code/game.ts` appelle `new Game(app, config)` sans session alors que `Game` en exige une : l'arbre ne compile pas tel quel.

## Architecture cible

### Règle de rangement

Un fichier va dans `server` si seule l'autorité l'exécute, dans `game` si seul le client l'exécute, dans `shared` si les deux l'importent. Il garde son chemin `<Feature>/<Dossier>/<Fichier>` : seul le paquet change, donc les imports internes à une feature bougent peu.

```
apps/shared/
  contracts/  cards/          (existant, inchangé)
  features/<Feature>/         état que les deux mondes portent : composants, ressources,
                              contrats, règles pures, paires capture/apply de réplication
  features/Core/ECS/          noyau ECS, événements, GameRuntime
  features/Net/               protocole (GameCommand, ReplicationFrame), Snapshot
  lobby/                      configuration de lobby, effectif, vue de salle, noms de messages
apps/server/src/
  index.ts  ServerEnv.ts
  rooms/                      Colyseus : cycle de vie, messages, tick. Aucune règle de jeu.
  lobby/                      places et politique de configuration, sans Colyseus
  App/                        GameHost, registerAuthority
  <Feature>/                  systèmes d'autorité et stockage qui mute l'état
apps/game/code/
  App/                        flux d'application, Game, GameClient, registerClient
  Lobby/                      matchmaker, session Colyseus, écran d'attente, panneau dev
  <Feature>/                  entrées, extractions, rendu, view.ts
apps/tests/                   seul endroit qui importe game ET server : boucle complète
```

Sens des imports : `shared` n'importe que `shared` ; `server` et `game` importent `shared` ; `game` et `server` ne s'importent jamais ; `tests` importe tout.

### Répartition mesurée (analyse du graphe d'imports, hors tests)

| Feature | → `server` | → `shared` | reste dans `game` |
|---|---|---|---|
| Core | `GameCycle`, `SimulationStep`, `FixedTimestep` | ECS, événements, `GameRuntime`, contrats, horloge | `Input`, `FrameEnd`, `PixiPlatform`, rendu |
| Attributes | `ModifierExpiration`, `EffectApplication`, `ModifierRemovals` | magasin de modificateurs, écrivain, réplication | — |
| Cards | `CardCommands`, `Storage/CardPlay`, `Storage/CardCreation` | catalogue, main, règles, file de commandes, faits | 3 systèmes d'entrée, sélection, créateur, rendu (23 fichiers) |
| Map | `ClearMap`, `Storage/CellPlacement`, `PlacementCells` | grille, index, règles de pose, réplication | caméra, survol, extractions, rendu (30) |
| Plants | les 7 systèmes et `Behaviors/` (18 fichiers) | catalogues, composants, équilibrage | — |
| Player | `StaminaRecovery`, stamina, `PlayerBalance` | effectif, réplication | sélection, HUD (7) |
| Weather | `SeasonalWeather`, `WeatherPublish`, `WeatherMath` | override, réplication | panneau (4) |
| Season | — | tout (la réplique recalcule la saison depuis l'horloge reçue ; à confirmer au lot) | — |
| Net | `ReplicationExtraction`, `CommandDispatch`, `CommandValidation` | protocole, `Snapshot` | `ReplicationApply`, `CommandUplink` |
| DevTools | — | — | tout (10) |

Total : 46 fichiers vers `server`, environ 100 vers `shared`, 92 restent dans `game`.

### Composition d'une feature

Chaque `main.ts` actuel enregistre les deux côtés à la fois ; il se scinde en trois portes, une par paquet :

- `apps/shared/features/<F>/main.ts` : `install<F>State(runtime, config)` (ressources et composants) et les types publics.
- `apps/server/src/<F>/main.ts` : `register<F>Authority(runtime)`.
- `apps/game/code/<F>/main.ts` : `register<F>Client(runtime)`, et `view.ts` inchangé.

D'une feature à l'autre, on n'importe que `main` (ou `view`) du paquet voulu : c'est la règle `life/feature-boundaries` actuelle, étendue aux trois racines.

`App/registerGameSimulation.ts` se scinde de même en `apps/server/src/App/registerAuthority.ts` et `apps/game/code/App/registerClient.ts`. `HeadlessPlatform` est supprimé si l'autorité de Core ne demande plus de plateforme.

### Mécanique

- **Alias** : `server` reçoit le même alias `@/*` → `apps/*` que `game` (`paths` dans `apps/server/tsconfig.json`, lu par `tsx`). La règle ESLint de `apps/shared` autorise `@/shared/**` et continue d'interdire `game`, `server`, Pixi, `window`, `document`.
- **Build serveur** : `tsc --noEmit` pour les types, puis `esbuild --bundle --platform=node --packages=external` vers `dist/index.js` (un `tsc` seul ne résout pas l'alias). `esbuild` ajouté en devDependency.
- **Typage** : `apps/server/tsconfig.json` inclut `../shared` sans la lib DOM, ce qui prouve que `shared` ne dépend pas du navigateur. L'`include` de `apps/game/tsconfig.json` devient `["code", "../shared"]`.
- **Tests** : un seul `vitest.config.ts` à la racine (alias `@`, `apps/**/*.test.ts`) ; `npm test` lance tout.
- **Frontières** : `scripts/eslint-life-plugin.mjs` gagne `life/package-boundaries` (sens des imports ci-dessus, avec une liste d'exceptions à vider lot par lot, comme `knownDeepImports`). `scripts/check-import-cycles.mjs` parcourt les trois racines.

## Lobby

### Contrat partagé — `apps/shared/lobby/`

- `LobbyConfig.ts` : **une seule table** `LOBBY_CONFIG_FIELDS` décrit chaque réglage (clé, libellé, min, max, défaut). Premiers champs : `teamCount`, `playersPerTeam`, `gridWidth`, `gridHeight`. Le serveur en tire la validation (`resolveLobbyConfig(raw: unknown)`, champ par champ, borné), le panneau dev en tire son formulaire. Ajouter un réglage = ajouter une ligne.
- `Roster.ts` : `createRoster(config)` produit équipes (`team-1…`) et joueurs (`player-1…`), avec une palette de couleurs prolongée par rotation de teinte. Remplace `createLocalPlayerConfigs` et `DEFAULT_TEAMS` (`Player/Storage/PlayerRoster.ts`, `Player/constants.ts`), figés à 2 × 2.
- `rulesOf(config): GameRulesConfig` : seul endroit qui traduit un lobby en règles de partie. `GameRulesConfig` (aujourd'hui dans `App/GameConfig.ts`) passe dans `shared` et porte l'effectif.
- `LobbyView.ts` : `{ roomId, phase: "waiting" | "playing", config, seats: [{ playerId, teamId, label, occupied, connected }] }`.
- `Messages.ts` : nom de salle `game` ; messages `welcome`, `frame` (serveur → client), `command`, `snapshot` (client → serveur).

### Serveur — `apps/server/src/`

`rooms/GameRoom.ts`, selon ce que préconise Colyseus 0.18 :

| Moment | Action |
|---|---|
| `onCreate(options)` | `config = policy.resolve(options.config)` ; `maxClients = seatCount(config)` ; état `waiting` ; `setMetadata` (résumé public, lisible plus tard par un `LobbyRoom`) |
| `onJoin` | première place libre ; si toutes prises → `start()` |
| `start()` | `lock()` ; `new GameHost(rulesOf(config))` ; à chaque client `welcome` (règles, son joueur, durée du pas) puis l'état complet ; `setTimestep` + `FixedTimestep` : un `host.step()` par pas, diffusé en `frame` |
| `messages.command` | `host.submit(raw, sender)` : `parseGameCommand` et `isCommandAllowed` existent déjà |
| `messages.snapshot` | renvoie `host.snapshot()` |
| `onDrop` | en attente : place libérée ; en partie : `allowReconnection(client, 20)` et place marquée déconnectée |
| `onReconnect` | renvoie `welcome` et l'état complet |
| `onDispose` | `host.destroy()` (salle vide = détruite, `autoDispose` par défaut) |

- **État de salle** (`rooms/LobbyState.ts`) : un Schema Colyseus pour la phase, la config et les places, synchronisé tout seul, y compris aux arrivants. API `schema()` sans décorateurs (le `tsconfig` a `useDefineForClassFields`), à vérifier dans `node_modules/@colyseus/schema` au lot. Les trames de jeu restent des messages.
- **Places** (`lobby/Seats.ts`) et **politique** (`lobby/LobbyPolicy.ts`) : fonctions pures, testées sans Colyseus. En dev la politique accepte la config demandée ; sinon elle impose la config par défaut.
- **Accès** (`ServerEnv.ts`, seule lecture de `process.env`) : `server.listen(port, host)` avec `host = 127.0.0.1` par défaut, donc injoignable hors de la machine ; `LIFE_HOST=0.0.0.0` pour exposer. Le paramètre `hostname` existe dans `@colyseus/core` installé mais pas dans la doc : essai fait, `npm run dev:server:lan` répond sur l'IP du réseau local (marche à suivre : `apps/server/README.md`, « Jouer à deux machines »). `LIFE_DEV=1` (mis par `npm run dev:server`) ouvre la config libre et les commandes de réglage (`CommandSender.dev`).

### Client — `apps/game/code/`

- `Lobby/Matchmaker.ts` : `quickJoin(): Promise<LobbySession>` et `create(config): Promise<LobbySession>`. `LobbySession` expose la `LobbyView`, ses changements, le démarrage (qui remet une `GameSession`) et la fermeture.
- `Lobby/ColyseusMatchmaker.ts` : seul fichier qui connaît `@colyseus/sdk`. `quickJoin` = `client.joinOrCreate("game")`, la méthode recommandée (elle ignore les salles verrouillées). `create` = `client.create("game", { config })`. URL du serveur : `VITE_SERVER_URL`, défaut `http://localhost:2567`.
- `Lobby/ColyseusSession.ts` : implémente l'interface `GameSession` existante sur une salle. `GameClient` ne change pas.
- `App/AppFlow.ts` : `connexion → attente → partie`. À la perte de la salle (serveur relancé par `tsx watch`), retour à `connexion` et nouvelle tentative. `Game` n'est construit qu'à l'arrivée de `welcome`.
- **Écran d'attente** (`Lobby/Rendering/`, `Lobby/view.ts`) : `presentLobby(view, maPlace)` (pur, testé) puis un rendu Pixi : places par équipe, occupées ou libres, « toi », compteur.
- **Panneau dev** : affiché si `devOptions.display.devUi`. Un champ par ligne de `LOBBY_CONFIG_FIELDS`, bouton « Créer le lobby » → quitte la salle, `matchmaker.create(config)`. Un lobby 1 × 1 démarre aussitôt : c'est le chemin pour jouer seul.

### Chemin vers un vrai système de lobby

`GameSession`, `LobbyView`, `LobbyConfig` et `GameHost` ne bougent pas ; seuls changent le `Matchmaker` et la politique.

| Besoin | Mécanisme Colyseus | Changement |
|---|---|---|
| Liste des salles | `LobbyRoom` + `.enableRealtimeListing()` | `Matchmaker.list()` ; les métadonnées sont déjà publiées |
| Invitation | `setPrivate()` + `joinById` | `Matchmaker.joinById()` |
| Modes de jeu | `.filterBy(["mode"])` | préréglages dans `LobbyPolicy` |
| File d'attente | Queue Room, `consumeSeatReservation` | nouveau `Matchmaker` |
| Comptes | `static onAuth` | place liée au compte et non à la connexion |
| Interdire la création côté client | `matchMaker.controller.exposedMethods` | `index.ts` |
| Ouverture au réseau | `getCorsHeaders`, liste d'origines | `ServerEnv` |

## Lots

Chaque lot se termine vert (`npm run lint`, `npm test`, `npm run build`). Commit seulement à ta demande.

| # | Lot | Taille | Contenu |
|---|---|---|---|
| 0 | Base saine | S | Session en cours arrêtée ; `game.ts` branché sur `LocalSession` ; tout vert |
| 1 | Outillage | M | Alias et build serveur, vitest racine, `apps/tests`, `life/package-boundaries`, cycles sur trois racines. Rien ne bouge encore |
| 2 | Core | M | Noyau ECS, événements, `GameRuntime`, contrats → `shared` ; `GameCycle`, `SimulationStep` → `server` |
| 3–8 | Attributes, Season, Weather, Player, Map, Plants | S à M chacun | Scinder `main.ts`, déplacer l'état puis l'autorité, tests avec leur sujet |
| 9 | Cards | M | Idem ; la part cliente est la plus grosse |
| 10 | Net et App | M | Protocole → `shared` ; `GameHost`, `registerAuthority` → `server` ; `LocalSession` → `apps/tests` |
| 11 | Tests de boucle complète | L | `GameSimulation.integration.test.ts` (54 tests), `GameHost.test.ts`, `FrameContract.test.ts` passent par hôte + client dans `apps/tests` ; suppression de `side`, `RuntimeRole`, `standalone` |
| 12 | Effectif paramétrable | M | `LobbyConfig`, `createRoster`, `rulesOf` ; HUD et couleurs pour N équipes |
| 13 | Salle serveur | M | `GameRoom`, `LobbyState`, places, politique, `ServerEnv` |
| 14 | Client en ligne | M | `@colyseus/sdk`, `ColyseusMatchmaker`, `ColyseusSession`, `AppFlow` |
| 15 | Écran d'attente et panneau dev | M | Présentation, rendu, création de lobby configuré |
| 16 | Clôture | S | Exceptions ESLint vidées, `README.md` de contrat par feature et par paquet, `docs/REFACTORING_PLAN.md` amendé (le réseau n'est plus hors périmètre), ce plan copié dans `docs/` |

Pendant les lots 2 à 10, le jeu tourne encore dans le navigateur par `LocalSession` : `game` importe `server` par une exception listée, retirée au lot 14. Les tests à monde unique servent de filet jusqu'au lot 11.

## Vérification

- **À chaque lot** : `npm run lint && npm test && npm run build` depuis la racine.
- **Séparation** (après le lot 11) : aucun `readonly side` ni `RuntimeRole` dans le dépôt ; `apps/game/dist` ne contient aucun nom de système d'autorité (`grep` de `plants.growth`) ; le bundle serveur ne contient pas `pixi` ; `apps/server` type sans lib DOM.
- **Lobby, à la main** : `npm run dev:server` puis `npm run dev`.
  1. Un onglet : écran d'attente, 1 place prise sur 4.
  2. Trois onglets de plus : ils rejoignent la même salle, la partie démarre à 4, chacun n'incarne que son joueur.
  3. Un cinquième onglet : nouvelle salle en attente.
  4. Panneau dev, lobby 1 × 1 : la partie démarre seule. Lobby 3 équipes × 1 : trois couleurs, démarrage à 3.
  5. Recharger un onglet en partie : il retrouve sa place et l'état complet.
  6. Relancer le serveur : les onglets reviennent à l'écran d'attente.
  7. `curl http://<IP du réseau local>:2567` échoue ; `curl http://127.0.0.1:2567` répond.
- **Automatique** : places et politique testées en pur ; `GameRoom` testée avec `@colyseus/testing` si sa version 0.18 existe, sinon par un client SDK contre un serveur lancé dans le test.

## Hors périmètre

- Liste de salles, invitations, file d'attente, comptes : le chemin est tracé ci-dessus, rien n'est construit.
- Prédiction côté client et compensation de latence.
- État de jeu en Schema Colyseus : les trames restent des messages tant qu'aucune mesure ne demande mieux.
- Déploiement et exposition du serveur hors de la machine locale.

## Exécution

État au 23 décembre 2026 : lots 0 à 16 exécutés. Vérifications finales depuis la racine : `npm run lint` (ESLint et cycles), `npm test`, `npm run build` (client Vite, serveur `tsc` puis bundle esbuild, typage de `apps/tests`) sans erreur. Rien n'est commité.

Contrôle en navigateur fait (Chrome headless, serveur et Vite sur des ports de test) : écran d'attente 1/4 ; quatre onglets remplissent la salle et la partie démarre, chacun avec son joueur ; un cinquième onglet ouvre une nouvelle salle ; lobby 1 × 1 créé par le panneau dev, carte jouée par le réseau ; onglet rechargé en partie, place retrouvée ; « Leave game » ramène à l'écran d'attente ; lobby 3 × 1 avec trois couleurs, la pose d'un client visible chez les deux autres ; serveur arrêté puis relancé, les onglets passent par « Server unreachable » et reviennent en attente. Serveur lancé sans `LIFE_HOST` : `curl` répond sur `127.0.0.1`, la connexion est refusée sur l'adresse du réseau local.

### Écarts au plan

| Lot | Prévu | Fait | Pourquoi |
|---|---|---|---|
| 1 | build serveur `esbuild --bundle --packages=external` | plus `--alias:@/shared=../shared` | avec `--packages=external`, esbuild prend `@/shared/…` pour un paquet npm et le laisse hors du bundle : le serveur construit ne démarrait pas |
| 2 | — | `EventFlushSystem` partagé (`core.event-flush`) vide les files d'événements ; `FrameEndSystem` reste client | l'autorité n'a pas de fin de frame cliente : ses faits s'accumulaient d'un pas à l'autre |
| 11 | les gros tests d'intégration passent par hôte + client | ils gardent un monde unique, assemblé par `apps/tests/standalone.ts` (état + autorité + client, sans réseau) | 54 tests lisent l'état de l'autorité et pilotent des entrées clientes dans la même frame ; le chemin hôte ↔ client est couvert à part (`apps/tests/App/GameHost.test.ts`, `apps/tests/Lobby/OnlineGame.test.ts`) |
| 12 | `apps/shared/lobby/Roster.ts` | l'effectif reste dans Player : `createRoster(shape)` et `RosterShape` (`features/Player/Storage/PlayerRoster.ts`), `createTeams(count)` (`features/Player/constants.ts`) | c'est l'état de Player ; le lobby n'en donne que la forme, par `rulesOf` |
| 12 | — | `step` dans `LOBBY_CONFIG_FIELDS` | le formulaire dev en tire ses boutons − / + |
| 13 | `index.ts` déclare le serveur | `GameServer.ts` (`createGameServer`) le déclare, `index.ts` lit l'environnement et écoute | un test lance le même serveur sur un port libre |
| 13 | politique : `resolve` | plus `rulesFor(config)` et `devCommands` | les règles communes à toute partie hébergée (vitesse maximale) quittent `game.ts` pour le serveur ; un mode de jeu sera un autre jeu de règles |
| 13 | `defineServer` importé de `colyseus` | importé de `@colyseus/core` | le paquet `colyseus` charge `@colyseus/tools`, qui lit des fichiers `.env` : `ServerEnv.ts` reste le seul lecteur de l'environnement. La dépendance `colyseus` n'est plus importée |
| 13 | `rooms/` et `lobby/` | idem, avec une porte `lobby/main.ts` et `App/main.ts` | la règle `life/feature-boundaries` s'applique à tout dossier de `apps/server/src` |
| 13 | test avec `@colyseus/testing` s'il existe en 0.18 | client `@colyseus/sdk` contre un vrai serveur lancé par le test (`rooms/Testing/testServer.ts`) | `@colyseus/testing` 0.18 demande `@colyseus/tools` ; le SDK suffit et teste le vrai chemin |
| 14 | `Lobby/ColyseusSession.ts` | `Lobby/Sessions/RemoteSession.ts`, sans import du SDK | `ColyseusMatchmaker.ts` est le seul fichier qui connaît le SDK, et une règle ESLint l'impose |
| 14 | `GameSession` dans `App/Sessions` | `Net/Types/GameSession.type.ts`, exportée par `Net/main` | App et Lobby la lisent toutes les deux |
| 13, 15 | démarrage automatique quand la dernière place est prise | message `start` envoyé par l'hôte, vérifié par le serveur ; bouton « Start game » sur son écran d'attente. L'hôte est le client présent depuis le plus longtemps | demande faite après le plan ; vaut aussi pour un lobby 1 × 1 |
| 14 | — | message `seat` (serveur → client) | l'écran d'attente doit savoir quelle place est la sienne avant le début de la partie |
| 14 | `Matchmaker` : `quickJoin`, `create` | plus `resume()`, et un jeton de reconnexion gardé par l'onglet (`sessionStorage`) | c'est ce qui rend sa place à une page rechargée ; le SDK ne retente seul que trois fois, puis `AppFlow` reprend par `resume` |
| 14 | URL par défaut `http://localhost:2567` | la machine qui sert la page, port 2567 ; `VITE_SERVER_URL` la remplace | identique en dev, et juste le jour où la page est servie d'ailleurs |
| 15 | panneau dev sur l'écran d'attente | plus un bouton « Leave game » dans le panneau dev en jeu, et le dernier lobby demandé gardé dans `localStorage` | une page rechargée reprend sa partie : sans bouton, impossible de revenir à l'écran des lobbies |

### Ajouté après le plan (23 décembre 2026)

Liste des lobbies en direct et choix de la place, à la place de l'entrée automatique dans la première salle : `Matchmaker.quickJoin` disparaît, remplacé par `browse()` et `join(roomId, seat)`. Une salle n'est plus verrouillée au démarrage : une partie lancée où une place s'est libérée se rejoint. Voir `apps/shared/lobby/README.md`.

### Restes connus

- `ControlledPlayersResource` et `SelectedPlayerResource` sont définis dans `apps/shared/features/Core/Contracts/Player.contract.ts` alors que seul le client s'en sert.
- Le libellé « Team colors (blue / red) » du panneau dev date de l'effectif fixe.
- Chaque trame porte le petit état en entier (horloge, joueurs, mains, météo), vingt fois par seconde : à mesurer avant d'ouvrir le serveur au réseau.
- Un lobby n'a pas de nom : la liste montre le début de son identifiant.
- Une salle en partie continue de tourner tant qu'un joueur y est attendu ; elle se ferme quand le dernier est parti pour de bon.
