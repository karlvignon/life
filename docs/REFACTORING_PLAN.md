# Plan de refactorisation ECS par lots (une feature = un lot)

## Contexte

L'audit de `apps/game/code` contre `docs/` a montré un noyau ECS sain (465/465 tests, lint, cycles et typage verts) mais des frontières de features poreuses : contrats entassés dans `Core`, imports vers les dossiers internes, plusieurs écrivains pour une même valeur, ordre de frame implicite, et un bug de pose confirmé. Les cinq `ECS_MIGRATION_PLAN.md` décrivent des classes disparues et ne servent plus de référence.

Ce plan les remplace. Chaque lot correspond à une feature implémentée ; chaque étape cite la règle de `docs/` qui la justifie.

**Décisions prises**

1. Sélection de forme de naissance (`essence:select`, `birth-shape:select`) : **supprimée**.
2. Commandes `spawn-cell` / `despawn-cell` de la file Map : **retirées** (le `CellCommandGateway` utilisé par Plants reste, c'est le chemin de production).
3. Autorité serveur : **prioritaire**. Le lot Cards passe avant Plants, et chaque lot applique les contraintes « prêt pour l'autorité » ci-dessous.

**État** : tous les lots sont exécutés (voir « Exécution » en fin de document, avec les écarts au plan). Rien n'est commité.

**Suite** : le code réseau, tenu hors périmètre ici, est l'objet de `docs/SERVER_SPLIT_PLAN.md` : séparation `game` / `server` / `shared`, autorité sur le serveur, lobbies. Les chemins `apps/game/code/…` cités plus bas sont ceux d'avant cette séparation.

## Références

| Code | Document |
|---|---|
| ECS-R n | `docs/ECS/README.md`, « Critical rules », règle n |
| ECS-2 | `docs/ECS/02-ecs-architecture-and-runtime.md` |
| ECS-3 | `docs/ECS/03-ecs-feature-file-structure.md` |
| ECS-4 | `docs/ECS/04-adding-a-feature-decision-tree.md` |
| H-R | `docs/README (1).md`, « Core principles » |
| H-1 … H-4 | `docs/01-…` à `docs/04-…` (architecture hybride) |
| GAS-2, GAS-4 | `docs/GAS/02-…`, `docs/GAS/04-…` |

Tailles : S (≤ une demi-journée), M (un à deux jours), L (plus).

## Étape A — à l'approbation

- `git rm` de `Core/`, `Map/`, `Plants/`, `Player/`, `Weather/ECS_MIGRATION_PLAN.md` (sous `apps/game/code/`). Aucun fichier de code ou de config ne les référence (grep vérifié).
- Copie de ce plan dans `docs/REFACTORING_PLAN.md`.
- Justification : ECS-4 Step 10 demande un contrat de feature à jour ; H-1 §3 demande des dépendances documentées. Un plan qui cite `PlayerSystem` ou `MapController` contredit le code.
- Non touchés ici : `Map/LIFECYCLE.md` (modifications non commitées dans ton arbre) et `Map/BIRTH_COMPETITION.md`, traités au lot Plants ; `PROMPT_GUIDELINES.md`, `FILES.md`, `apps/game/FILE_STRUCTURE.md`, périmés mais hors demande.

Conseil avant le lot 0 : commiter l'arbre actuel (~141 fichiers modifiés sur `feat/fixed-map-camera`) pour que chaque lot soit un commit relisible. Je ne commite que si tu le demandes.

## Règles communes à tous les lots

**Définition de terminé** (ECS-4 §8) : tests, `eslint`, `check:cycles`, `tsc` verts ; accès `reads`/`writes` exacts ; un seul écrivain par valeur ; changements structurels par `CommandBuffer` ; `README.md` de contrat de la feature écrit (ECS-4 Step 10 : fragments et tags possédés, systèmes et ordre, changements structurels, dépendances).

**Prêt pour l'autorité** (décision 3 ; ECS-2 §9, GAS-2 §7.1, H-R « Treat networking… as design constraints ») :
- Une commande est une donnée sérialisable : identifiants, coordonnées, pas d'instance de classe ni de closure.
- La commande est revalidée par le propriétaire de l'état ; rien de ce que calcule le client (coût, possession) n'est cru (H-4 §7 : « the `RequestCast` command must validate again »).
- Le point d'entrée simulation d'une feature (`main.ts`) ne charge jamais Pixi ; la présentation vit dans `view.ts` (H-1 §7 règle 8, ECS-2 §8).

**Ne pas sur-construire** : chaque ajout au noyau a un consommateur nommé dans ce plan (ECS-4 Step 8 : « Do not build a generalized framework before validating the concrete feature » ; H-1 §9).

**Valeurs d'équilibrage** : une valeur se change à un seul endroit et les tests dérivent leurs attentes de la config (ECS-3 §5 « Data » ; H-1 §9 « Duplicate authoritative values »).

## Lot 0 — Préalables : suppressions décidées (S)

Retirer d'abord le code sans émetteur réduit la surface de tous les lots suivants (H-1 §9 « Excessive abstraction before the game has demonstrated a real need » ; ECS-3 §11).

**0.1 Décision 1 — sélection de forme de naissance**
- Supprimer les deux événements dans `Cards/Types/CardUi.type.ts:33-34` et leurs lectures dans `Cards/Systems/CardsInput.system.ts:71-80` (et `GameBalanceResource` de ses `writes`, l.59).
- `Core/Resources/GameBalance.resource.ts` : retirer `setBirthShape` et `birthShapeRevision` ; les formes deviennent une table en lecture seule fixée à la config.
- Retirer le suivi de révision : `Cards/Systems/CardsRender.system.ts:57-60`, `renderedBirthShapeRevision` dans `CardsView.resource.ts`, `Cards/main.ts:144`.
- Tests : `GameBalance.resource.test.ts:55-61, 96-98` supprimés ; `App/GameSimulation.integration.test.ts:703, 736-742` convertis en config `gameData.birthShapes` pour garder la couverture de chaque forme ; l'assistant `essence:select` (l.157) remplacé par `card:select` ; `BirthShapePattern.integration.test.ts:99` adapté.
- Justification : H-4 §12 (« Avoid storing mutable instance state in a shared asset definition ») ; H-1 §5 « Data-Driven » (définitions immuables). Supprime aussi l'écriture de Cards dans une ressource Core.

**0.2 Décision 2 — `spawn-cell` / `despawn-cell`**
- Retirer les deux variantes de `MapCommand` (`Map/Resources/MapCommandQueue.resource.ts:64-65`), supprimer `Map/Systems/SpawnCell.system.ts` et `DespawnCell.system.ts`, leur enregistrement et leurs exports (`Map/main.ts:56-57, 115-116`).
- Migrer `Map/Systems/MapStructuralSystems.test.ts` (une douzaine d'`enqueue`) vers le chemin de production : `CellCommandGatewayResource.spawn/despawn` (`installMapResources.ts:74-77`). Les tests de rollback restent valables, ils portent sur `queueSpawnLivingCell`.
- Justification : H-2 §4 (une commande est une requête adressée à un propriétaire ; ici personne ne l'émet) ; ECS-4 §7.

## Lot 1 — Core (L, en deux parties)

Tous les autres lots en dépendent.

### 1A — Noyau ECS et contrat de frame

**1.1 Test de contrat de frame** (`App/FrameContract.test.ts`, S)
- Ajouter `Scheduler.describe()` (nom, phase, priorité, `after`/`before`, `reads`/`writes`) dans `Core/ECS/Scheduler.ts` et figer l'ordre complet du jeu via `getExecutionOrder()`.
- À faire avant de toucher aux priorités : aujourd'hui l'ordre tient à des nombres dispersés (-100, -90, -80, -50, 10 à 40, 900).
- Justification : ECS-4 Step 5 (phase et dépendances d'ordre écrites pour chaque Processor) ; H-2 §9 (l'ordre d'exécution doit rester lisible).

**1.2 Ordre explicite** (S ici, puis une étape par lot)
- Chaque feature exporte ses noms de systèmes (`CORE_SYSTEMS`, `MAP_SYSTEMS`…) depuis son `main.ts` ; un `after` inter-feature devient un import au lieu d'une chaîne (`"map.placement"`, `"map.hover-input"`).
- La priorité numérique est réservée aux bornes de frame de Core (`Input.system.ts`, `FrameEnd.system.ts`) ; le test 1.1 échoue si une feature en déclare une.
- Justification : ECS-3 §5 « Processors » (« defined execution dependencies where required ») ; H-1 §9 (« Events that hide required ordering »).

**1.3 Vérification des accès déclarés** (M)
- Enregistreur d'accès activable en test (`Core/ECS/Testing/AccessRecorder.ts`, branché sur `World` et `ResourceStore`) : le test 1.1 fait tourner N frames et vérifie, pour chaque système, accès réels ⊆ `reads ∪ writes`.
- Même test : un type n'a d'écrivains que dans une seule feature, sauf liste d'exceptions explicite et commentée.
- Limite connue : pour une ressource mutable, l'enregistreur ne distingue pas lecture et écriture ; il garantit seulement la déclaration.
- Justification : ECS-2 « Entity Query » (« declare read/write access accurately ») ; ECS-2 §6 (« single-writer ownership ») ; ECS-4 §8.

**1.4 Tags et exclusion dans les requêtes** (S)
- `defineTag(name)` dans `Core/ECS/ComponentType.ts` ; `world.query(A, B).without(T)` dans `Core/ECS/Query.ts`.
- Consommateurs : `DyingTag`, `NewbornTag` (lot 6), `LivingCell` (lot 3).
- Justification : ECS-2 « Tag », « Entity Query » (required/optional/excluded) ; ECS-4 §4.2.

**1.5 Observateur de retrait** (S)
- `world.observeRemoved(type, handler)`, appelé depuis `World.destroyEntity` et `removeComponent`, donc seulement au flush.
- Consommateur : nettoyage des modificateurs par Attributes (lot 2), aujourd'hui fait à la main par Map.
- Justification : ECS-2 « Observer Processor » (« initialization, registration/unregistration… or cleanup ») ; ECS-2 §3 étapes 7-9 ; ECS-4 §4.5.

**1.6 Condition d'exécution et pas de simulation** (M)
- `System.runIf?(world)` évalué par `Scheduler.run`.
- `core.game-clock` (`Core/Systems/GameCycle.system.ts`), seul producteur de cycles, publie `SimulationStepResource { cycle, active }` dans un nouveau `Core/Contracts/Simulation.contract.ts`. Elle remplace `SimulationCycleResource`, `GameClock.currentCycle` en double et `EvolutionPipeline.cycle/stepActive`.
- Fournir un assistant de test `advanceSimulationStep(world)` : les tests Plants isolés posent aujourd'hui le cycle à la main.
- Justification : H-4 §5 (un propriétaire par valeur) ; ECS-4 §7 (« one Processor owning an entire gameplay domain » : `plants.evolution` porte la porte dont dépendent six systèmes) ; ECS-2 §3 étape 2.

**1.7 Règle transactionnelle** (S, documentation et test)
- Écrire dans `Core/ECS/Scheduler.md` : dans un système qui met des commandes en file, toute mutation directe liée passe par `commands.defer` ou `stageResourceMutation`, car `discard()` n'annule que celles-là. C'est la cause du débit de stamina non remboursé.
- Justification : ECS-2 « Mass Command Buffer », §7.

### 1B — Contrats et frontières

**1.8 `Core/Contracts` : un fichier par domaine propriétaire, des contrats seulement** (M)
- `Cell.contract.ts` garde les sept composants de cellule, `LivingCellData`, le gateway et l'accès spatial : quatre features les lisent et leur sens est stable (ECS-3 §6 option A). Ajouter en tête la table propriétaire / écrivain de chaque composant (ECS-2 §6).
- `WeatherSnapshotResource` → `Core/Contracts/Weather.contract.ts`, sur le modèle de `Season.contract.ts`.
- `BLIND_SEEDING_BEHAVIOR_ID` → Plants, exporté par `Plants/main` (ECS-3 §6 option B : Map dépend déjà de Plants dans ce sens).
- Forme `BehaviorInstance` déclarée une seule fois dans `apps/shared/contracts/Behavior.ts` (aujourd'hui recopiée dans `Cell.contract.ts:67-71, 90-94` et `Plants/Components/BehaviorSet.component.ts:3`).
- Justification : ECS-3 §3 (« only genuinely shared, stable concepts ») ; ECS-3 §11 ; H-1 §9 (« A shared Core that becomes a dumping ground ») ; ECS-R 6.

**1.9 Éclater `GameBalance`** (M ; Player, Plants, Cards)
- Récupération de stamina → `Player/Definitions/PlayerBalance.ts` ; formes de naissance et durées de pousse → `Plants/Resources/PlantsBalance.resource.ts`, immuables depuis 0.1.
- `GameConfig.gameData` garde sa forme ; `App` route chaque partie vers sa feature. `Core/Resources/GameBalance.resource.ts` disparaît.
- Justification : H-1 §3 (« Configuration and content definitions separated from runtime state ») ; ECS-3 §5 « Data » ; H-1 §9 (« One manager/service that owns unrelated gameplay domains »).

**1.10 `DevSettings` réduit aux drapeaux d'affichage** (S)
- Reste dans `Core/Contracts/DevSettings.contract.ts` avec DevTools pour seul écrivain.
- `weatherOverride` part au lot 7 ; `cardStaminaCostsDisabled` devient une règle de partie de Cards au lot 5 (sous autorité serveur, un drapeau client ne peut pas changer un coût).
- Justification : H-4 §5 ; GAS-4 §5 « Authority and networking » (« Can clients exploit the request if validation is missing? »).

**1.11 Files d'intentions typées par feature** (M, migration lot par lot)
- Assistant `defineUiEvents<TMap>(name)` dans `Core/Events/` : chaque feature possède sa file typée. Suppression à terme de `uiEvents()` et de son `as unknown as` (`Core/Runtime/RuntimeResources.ts:112-118`). Core ne garde que la file des `GAME_COMMANDS`.
- Justification : H-2 §4 (commande = requête à un propriétaire) ; H-1 §7 règle 7 (« Do not introduce a global event bus for every method call ») ; H-1 §7 règle 6.

**1.12 Pixi hors de la simulation** (M)
- `StageResource` et `UiLayersResource` → `Core/Rendering/RenderResources.ts` ; `Platform.ts` et `FakePlatform.ts` sans import de valeur Pixi ; `Core/main.ts` scindé en simulation et vue.
- `App/registerGameFeatures.ts` scindé en `registerGameSimulation.ts` et `registerGamePresentation.ts`.
- Convention pour chaque feature : `main.ts` (simulation) et `view.ts` (extraction et rendu). ESLint : `pixi.js` autorisé seulement dans `**/Rendering/**`, `**/view.ts`, `Core/Infrastructure/**`, `App/Game.ts`, `game.ts`.
- Test `App/HeadlessSimulation.test.ts` : `registerGameSimulation` tourne avec `pixi.js` moqué pour lever une erreur à l'import.
- Justification : ECS-2 §8 (« Keep Actor interaction at explicit integration boundaries ») ; H-1 §7 règle 8 ; H-R ; ECS-2 §9.

**1.13 Règle ESLint de frontière** (S, puis resserrée par lot)
- Entre features, seuls `<Feature>/main`, `<Feature>/view` et `Core/Contracts` sont importables ; Core n'importe aucune feature.
- Activée dès ce lot avec une liste d'exceptions pour les violations actuelles (Map → Plants et Attributes : 18 imports ; Plants → Attributes : 13), vidée aux lots 2, 3 et 6.
- Justification : ECS-3 §4 (Public/Private) ; ECS-3 §11 (« exposing private implementation headers ») ; H-1 §7 règle 1 ; H-2 §9.

**1.14 Nettoyage** (S)
- Code mort signalé par l'audit, à reconfirmer par grep avant suppression : `GameClock.reset/getCurrentCycle`, `DEFAULT_MAX_STEPS_PER_FRAME`, `Controls.setBinding/getSnapshot`.
- `ParentLayoutBounds`, dupliqué dans Player, Weather, Cards et Map → `Core/Rendering/`.

## Lot 2 — Attributes (S à M)

**2.1 API publique** : compléter `Attributes/main.ts` (applicateur d'effets, lecteur d'attributs, port `InnateModifierSource`, types), migrer les 23 imports profonds de Plants et Map, retirer Attributes des exceptions de 1.13. — ECS-3 §4, §6 option B.

**2.2 Nettoyage possédé par Attributes**
- `registerAttributesFeature` enregistre `observeRemoved(LifeIdentityComponentType, …)` qui appelle `releaseCellModifiers` ; l'appel disparaît de `Map/Storage/LivingCellStorage.ts:151`.
- Exporter `clearAttributes(world)` (vide `ModifierStore` et `AttributeChangeLog`) ; `Map/Systems/ClearMap.system.ts:20` l'appelle au lieu de `ModifierStore.clear()`.
- Justification : ECS-4 §6 « Death transition » (« an Observer for cleanup reactions ») ; GAS-4 §5 « Removal and cleanup » ; H-2 §8 « Command handler » (« callers should not touch its state »).

**2.3 `attributes.modifier-expiration`** : déclarer `reads`/`writes`, `after: [CORE_SYSTEMS.gameClock]`, `runIf` sur le pas de simulation (vérifier d'abord que l'expiration se compte bien en cycles). — ECS-4 Step 5 ; ECS-2 §10 (éviter le « broad polling »).

**2.4 Contrat écrit** (`Attributes/README.md`)
- Le moteur est un service synchrone appelé par les systèmes des autres features, pas un système : la cascade létale exige une réponse immédiate. H-2 §8 « Direct interface call » ; H-2 §9 (« Do not use events for operations that require an immediate success/failure response »).
- Sémantique de durée, d'empilement et de retrait écrite en critères d'acceptation (GAS-4 §5 : « Never rely on an assumed default »), table des propriétaires (GAS-2 §9).
- Corriger le commentaire `main.ts:16` (« lu aussi par le serveur »).

**2.5 Exception hybride assumée** : les modificateurs restent dans `ModifierStore` et ne deviennent pas des fragments.
- Les modificateurs de case sont indexés par coordonnées et survivent aux cellules ; l'écrivain unique est verrouillé par lint. ECS-R 7 ; H-1 §5 « Specialized gameplay frameworks ».
- C'est en tension avec ECS-4 §4.9 (« Do not put per-entity state in a subsystem ») pour les modificateurs de cellule : à documenter. Déclencheur de révision : le jour où une requête doit filtrer les cellules par statut, passer à un fragment de statut plus tag (ECS-4 §6 « Temporary status effect »).

**2.6 Reportés** : index `lifeId → EntityId` pour supprimer le balayage de `ModifierRemovals.ts:33-41`, seulement si une mesure le justifie (ECS-R 8) ; bases pilotées par table au quatrième attribut (ECS-4 Step 8).

## Lot 3 — Map (M)

**3.1 Bug de pose** (S, peut partir avant tout le reste)
- Dans `Map/Utilities/PlacementRules.ts:48-55` et `Map/Systems/Placement.system.ts:84-92`, un occupant sans `EssenceRef` est une entité réservée dans la frame : rejet `occupied-pending` au lieu de `requireComponent`.
- Tests de non-régression : deux poses sur la même case dans la même frame → la seconde est refusée, aucune exception, stamina débitée une fois, la première cellule existe.
- Justification : ECS-2 « Entity View » (ne pas supposer stable le stockage d'une autre entité) ; ECS-4 Step 9 (« simultaneous requests ») ; H-4 §13 (tests des chemins d'échec).

**3.2 Commande de pose synchrone**
- Extraire le corps de `PlacementSystem.execute` en `placeCells(world, commands, request): PlacementResult`, exporté par `Map/main`. Map garde validation et mutation ; l'appelant obtient la réponse tout de suite. Prépare l'orchestration du lot 5.
- Justification : H-2 §8 « Command handler », « Direct interface call ».

**3.3 Un nom par clé** : supprimer les neuf coquilles de ré-export `Map/Components/*` et les alias de ressources (`MapCycleResource`, et `MapRevisionResource`, `MapChangeBufferResource`, `GridResource`, `SpatialIndexResource` là où ils doublent les clés `Cell*` de Core). — ECS-3 §6 (« Avoid duplicating semantically identical Fragments ») ; ECS-4 §7.

**3.4 Composition de la cellule** : Map ne pose plus les composants de Plants.
- `Plants/main` exporte `plantCellComponents(data, cycle)`, liste des paires type/valeur pour `EssenceRef`, `BehaviorSet`, `LifecycleState`, `Newborn` ; `queueSpawnLivingCell` (`LivingCellStorage.ts:94-114`) l'applique.
- Simple fonction, pas de registre de contributeurs. ECS-2 « Trait » (unité de configuration qui apporte les fragments d'une capacité) ; ECS-3 §5 « Traits ».

**3.5 `LivingCell { alive: true }` → tag** (charge utile constante). — ECS-2 « Tag ».

**3.6 Logique hors des fichiers de données** : `resolvePlacementCell` et `mergeBehaviors` sortent de `MapCommandQueue.resource.ts:26-61` vers `Map/Utilities/` ; de même les fonctions de `Types/Render.type.ts:52-101`. — ECS-R 1 ; ECS-3 §11.

**3.7 Intention `map:clear` possédée par Map** : lue par un système d'entrée de Map (elle est aujourd'hui dans `CardsInput.system.ts:105`). Map publie le fait « carte vidée » dans sa file d'événements ; Cards y réagit pour vider sa sélection. — H-2 §4 (commande contre événement) ; H-1 §6.

**3.8 API publique et vues**
- Réduire `Map/main.ts:115-192` à ce qui est consommé ; retirer les exports de systèmes, `LivingCellQueries`, `extractLivingCellSnapshot`, `MapRenderer.screenToGrid`, `clearResult` s'ils restent sans appelant.
- `main.ts` (simulation), `registerMapExtraction` (sans Pixi, absent côté serveur) et `view.ts` (rendu).
- Justification : ECS-3 §4 (« Do not expose every Fragment publicly by default ») ; ECS-2 §3 étape 10.

**3.9 Ordre et accès** : priorités 30 et 40 remplacées par `after` ; écarts de `reads`/`writes` signalés par 1.3 corrigés (Placement, MapExtraction, DebugOverlayExtraction, Clear).

**3.10 Tests manquants** : CameraInput, GridLayout, HoverInput, TileInfoExtraction, DebugOverlayExtraction. — ECS-3 §5 « Tests ».

**3.11 Identité** : documenter dans le contrat que `lifeId` est l'identité stable entre machines et `EntityId` un identifiant local. — ECS-2 §9 (« entity identity across machines »).

## Lot 4 — Player (S)

**4.1 Un seul écrivain de la stamina**
- `Player/main` exporte `canSpendStamina(world, playerId, cost)` et `spendStamina(world, commands, playerId, cost)`, bâtis sur `Player/Utilities/Stamina.ts` (`trySpendStamina` existe mais n'est jamais appelé). Le débit passe par `stageResourceMutation`, donc remboursé si la phase échoue.
- Transitoire : `resolvePayment` de `Placement.system.ts:136-151` appelle cette API ; il disparaît au lot 5.
- Tests : débit exactement une fois ; remboursement sur échec de phase ; seuls les systèmes `player.*` déclarent `StaminaComponentType` en écriture (via 1.3).
- Justification : ECS-2 §6 ; H-2 §5 (« Resource feature owns mana/stamina ») ; H-4 §13 (« only the owner mutates its state »).

**4.2 Gabarit d'entité** : extraire `spawnPlayers` et `createTeamCatalog` de `main.ts` (192 lignes) vers `Player/Storage/`. — ECS-2 « Entity Config and Entity Template ».

**4.3 Constantes en un endroit** : `Player/Definitions/PlayerBalance.ts` regroupe stamina maximale, stamina initiale et récupération (venue de 1.9). — ECS-3 §5 « Data ».

**4.4 Contrat** : `Core/Contracts/Player.contract.ts` reste un contrat partagé (lu par Cards et Map), avec table propriétaire / écrivain. `SelectedPlayerResource` est documenté comme état d'entrée du client : une commande porte toujours son `playerId`. — ECS-3 §6 option A ; H-3 §3 (« UI owns only selection and presentation state »).

**4.5 Ordre et vues** : `player.stamina-recovery` en `after: [CORE_SYSTEMS.gameClock]` (au lieu de -50) ; HUD dans `view.ts`. Pas d'étape d'extraction pour le HUD tant qu'il reste aussi petit (H-1 §9).

## Lot 5 — Cards (M à L, prioritaire par la décision 3)

**5.1 La main est une donnée** : `CardHandComponent { cardIds: readonly CardId[]; revision }`, cartes résolues par le catalogue (`Cards/Components/CardHand.component.ts`, `Cards/Utilities/CardHand.ts`). — ECS-R 1 ; ECS-2 « Fragment » ; ECS-2 §9 (fragments répliqués ou reconstruits).

**5.2 Commande `play-card` autoritaire**
- `CardCommandQueueResource` : `{ kind: "play-card", playerId, cardId, origin, rotation }`.
- Système `cards.play` (PreSimulation), orchestrateur du cas d'usage dans un seul système et un seul `CommandBuffer`, donc atomique :
  1. la carte est-elle dans la main de ce joueur ? Coût lu dans le catalogue, jamais dans la commande ;
  2. `validateSeeding` (requête publique de Map) ;
  3. `canSpendStamina` (requête publique de Player) ;
  4. validation : `spendStamina`, `placeCells`, retrait de la carte ; émission de `CardPlayed` ou `CardPlayRejected { reason }`.
- Supprimés : `createPlacementCommand` (`CardsInput.system.ts:146-186`), `PendingCardPlaysResource`, `cards.consumption`, le champ `staminaCost` de `place-cells`, `resolvePayment` dans Map, la rétention de 64 résultats si elle n'a plus de lecteur. Map ne dépend plus de Player.
- `cardStaminaCostsDisabled` devient `CardRulesResource`, lu par `cards.play`.
- Justification : H-1 §6 (commande, décision, transition, événement) ; H-2 §8 « Orchestrator » ; H-3 §3 feature B (le flux `ClaimRoute` traverse tour, route, ressources puis plateau) ; H-4 §7 ; GAS-2 §7.1 (« the server should validate and own the final outcome »).

**5.3 Création de carte par commande** : `create-card` dans la même file ; `cards.creator-input` ne fait qu'émettre, Cards recalcule le coût (`customCardCost`). — mêmes références que 5.2.

**5.4 Découper `cards.input`** : `cards.selection-input` (sélection, rotation, aperçu : état d'interface) et `cards.play-input` (clic → `play-card`). — ECS-4 §4.4 (« Keep Processors focused ») ; ECS-3 §5 « Processors ».

**5.5 Refus visibles** : `cards.render` affiche `CardPlayRejected` (aujourd'hui `reason` n'est jamais montré). — H-4 §14 étapes 5-6 ; H-4 §7 (`CastRejected(…, reason)`).

**5.6 Définitions immuables** : depuis 0.1, la forme de naissance est fixe ; `BirthShapePattern` (cache mutable, lecture par closure, `Cards/main.ts:80`) est remplacé par un `GridPattern` résolu à la construction du catalogue. — H-1 §5 « Data-Driven » ; H-4 §12.

**5.7 Une valeur, un seul endroit**
- Textes de règle dérivés des valeurs (`shared/cards/CardPower.ts:51/60, 72/80, 91/96, 116/122, 138/150`, `Fixture/spawn.card.ts:15`, `Mushroom/start.card.ts:11`), avec un test « le texte contient la valeur de la config ».
- Source unique des familles créables et des essences gratuites (`CustomCard.ts:189`, `CardCatalog.resource.ts:24, 109`) ; chemin de coût unique, testé par `customCardCost(draft) === catalog.addCard(createCustomCard(draft)).staminaCost` ; `isInsideGrid` dédupliqué.
- Justification : ECS-3 §5 « Data » ; ECS-2 « Fragment » (pas de donnée dérivée stockée sans raison) ; H-1 §9.

**5.8 Présentation séparée** : `Resources/` distingue simulation (catalogue, file de commandes, règles), état d'interface (sélection, brouillon) et poignées Pixi (déplacées vers `Rendering/`). `CardRenderer` reçoit un `CardViewData` et compare une révision au lieu de `JSON.stringify` (`Card.renderer.ts:121`). `main.ts` / `view.ts`. — H-1 §6 (la présentation n'est pas une seconde autorité) ; H-3 §3.

**5.9 Nettoyage** : code mort (`getCardDefinition`, `CardEffectDefinition`, accesseurs utilisés seulement en test), `CellCreatorEventMap` renommé, tests de code partagé rapprochés de `apps/shared` si la config vitest le couvre.

Hors périmètre : brancher Colyseus. Ce lot produit les commandes sérialisables et leur validation ; le transport est une feature nouvelle, pas une refactorisation.

## Lot 6 — Plants (M à L)

**6.1 Porte de pas** : les systèmes Plants déclarent `runIf` (1.6) ; `plants.evolution` perd la porte ; `cycle` et `stepActive` quittent `Plants/Resources/EvolutionPipeline.resource.ts`. Après ce retrait, ne pas redécouper `EvolutionSystem` (H-1 §9).

**6.2 `dying` → tag**
- `DyingTag` posé par `CommandBuffer` (GenerationMerge, WeatherEffect), consommé par `plants.lifecycle`, qui doit alors avoir `flushCommandsBefore`. Poser deux fois le même tag est idempotent : c'est la sémantique de fusion exigée pour plusieurs écrivains (ECS-2 §6).
- Pendant sa propre exécution, Lifecycle garde un ensemble local pour la cascade létale ; ce n'est plus une ressource (ECS-4 §4.1 : pas de fragment pour une valeur locale à une invocation).
- `Newborn { cause }` → `NewbornTag` : `cause` n'est jamais lu.
- Risque moyen : l'ordre est figé par `PlantsSystems.integration.test.ts`. Une pose de tag par mort, donc pas d'agitation structurelle (ECS-2 §7).
- Justification : ECS-4 §6 « Death transition » (Dead Tag, Processor, command buffer) ; ECS-4 §4.2 ; ECS-4 §4.9.

**6.3 Accès exacts et ordre** : écarts signalés par 1.3 (GenerationMerge écrit `pipeline.dying` l.80 ; Lifecycle lit sept composants non déclarés ; Growth appelle `effects.refresh` l.62). `plants.growth` et `plants.birth-competition` suivent tous deux `plants.evolution` et ne sont départagés que par l'ordre d'enregistrement : le rendre explicite. — ECS-4 Step 5.

**6.4 Systèmes minces, règles pures** : extraire `Behaviors/Lifecycle/LifecycleResolution.ts` de `Lifecycle.system.ts` (412 lignes), avec tests unitaires de `collectHookEffects` ; découper `EvolutionAlgorithms.ts` (563 lignes) en un fichier par algorithme. — ECS-R 2 ; ECS-3 §5 « Processors » ; H-4 §13 (tests de règles pures).

**6.5 Données mortes et doublons** : `lifecycleCause`, `acceptedBirths` en double (`BirthCompetition.system.ts:23`), `behaviorIds` dérivé stocké, `rotateOffset` en double (`LifecycleEffects.ts:129`, `EvolutionAlgorithms.ts:534`), `forEachMooreNeighbor` (double de `shared/contracts/Grid.ts:39`), `shared/contracts/index.ts` importé nulle part. — ECS-2 « Fragment » ; ECS-3 §5 « Fragments » (« no redundant data »).

**6.6 Configuration contre état d'instance** : l'état d'un comportement devient une union discriminée qui ne porte que la progression mutable ; la configuration (dont `offsets` de `cell.relative-sequence`, `builtinBehaviors.ts:59-69`, jamais relu) se lit dans la définition. Fichiers : `behaviorDefinitionFactory.ts:32-37`, `EvolutionAlgorithms.ts:300-304`. Touche les définitions de cartes. — H-4 §12 ; H-1 §5 « Data-Driven ».

**6.7 Un seul vocabulaire** : `CellBehaviorDefinition` (shared) et `BehaviorDefinition` (Plants) fusionnés dans `shared/contracts/Behavior.ts`, que le serveur lira. — ECS-3 §6.

**6.8 Frontières** : imports via `Attributes/main` (2.1) ; `plantCellComponents` (3.4) ; résultat de `gateway.despawn` pris en compte ; `PlantsBalance` (1.9).

**6.9 Documentation** : `Plants/README.md` (contrat) ; `Map/LIFECYCLE.md` et `Map/BIRTH_COMPETITION.md` déplacés ici puis alignés sur le code, sans écraser tes modifications en cours. — ECS-4 Step 10.

## Lot 7 — Weather (S)

**7.1** `WeatherOverrideResource` possédée par Weather et intention `weather:override` ; `weatherOverride` quitte `DevSettings` ; `WeatherPublish.system.ts:22` lit sa propre ressource. — H-4 §5 ; H-2 §8 « Command handler ».
**7.2** Ordre : `weather.seasonal` en `after: [SEASON_SYSTEMS.progress]` (au lieu de -80). `registerWeatherFeature` lit `SeasonStateResource` à l'enregistrement (`main.ts:35`) : rendre la dépendance explicite, avec une erreur claire si Season manque. — ECS-4 Step 5.
**7.3** `WeatherSnapshotResource` : écrivain unique `weather.publish`, inscrit dans le contrat (1.8). — ECS-2 §6.
**7.4** `main.ts` / `view.ts` ; faute `windStrenghRange` corrigée dans `shared/contracts/Weather.ts` ; `README.md` de contrat. `WeatherMath`, pur et à graine, ne change pas : c'est ce qu'exige un serveur déterministe (H-R).

## Lot 8 — DevTools (S)

**8.1** Une seule source pour les bascules : `DevUIState` dérive son affichage de `DevSettings` (suppression des cinq booléens de `DevUIState.resource.ts:21-25`), avec le test « un réglage initial à `true` s'affiche coché ». — H-4 §5 (une copie affichée ne mute pas l'autorité) ; H-1 §9.
**8.2** DevTools n'écrit plus chez les autres : vitesse de simulation par intention Core, override météo par Weather (7.1), vidage par Map (3.7), coût des cartes par `CardRulesResource` (5.2). `DevUIInput.system.ts:40, 45-57, 84`. — H-1 §7 règle 5 ; H-2 §9.
**8.3** `devtools.render` n'écrit plus `DevUIState` : extraction (RenderExtraction) puis rendu sur une vue immuable. Priorité 900 remplacée par un `after`. — H-1 §6 ; ECS-2 §3 étape 10.

## Lot 9 — Season (S)

**9.1** `season.progress` en `after: [CORE_SYSTEMS.gameClock]` (au lieu de -90).
**9.2** `Core/Contracts/Season.contract.ts` : en-tête propriétaire / écrivain.
**9.3** Rien d'autre. Saison, météo et cartes restent des modèles de domaine avec commandes : ECS-4 §2 (« Do not migrate an entire game into Mass solely for architectural uniformity ») ; H-3 §3 (« a hybrid architecture does not require ECS to be present in every game »).

## Ordre et dépendances

| Ordre | Lot | Dépend de | Débloque |
|---|---|---|---|
| A | Suppression des docs, dépôt du plan | — | — |
| 0 | Suppressions décidées | — | 1.9, 3, 5.6 |
| 3.1 | Bug de pose | — | (indépendant, à sortir tôt) |
| 1A | Noyau, contrat de frame | 0 | tous |
| 1B | Contrats, frontières | 1A | tous |
| 2 | Attributes | 1.5, 1.13 | 3, 6 |
| 3 | Map | 2 | 5 |
| 4 | Player | 1.9 | 5 |
| 5 | Cards | 3.2, 4.1 | autorité serveur |
| 6 | Plants | 1.4, 1.6, 2, 3.4 | — |
| 7, 8, 9 | Weather, DevTools, Season | 1B (8 après 3.7, 5.2, 7.1) | — |

## Hors périmètre

- Réécrire le stockage du noyau (archétypes, chunks) : aucune mesure ne le demande (ECS-R 8 ; ECS-4 Step 9).
- Transformer cartes, saison ou météo en entités.
- Le code réseau (Colyseus, `apps/server`) : fait depuis, voir `docs/SERVER_SPLIT_PLAN.md`.
- La sémantique du moteur d'attributs (durées, empilement).

## Vérification

À la fin de chaque lot, depuis la racine du dépôt :
- `npm test` — 465 tests verts aujourd'hui ; le total bouge avec les tests ajoutés et supprimés, aucun échec toléré.
- `npx eslint .`, `npm run check:cycles`, `npx tsc --noEmit -p apps/game`.

Tests ajoutés par le plan, qui servent de preuve par lot :
- `App/FrameContract.test.ts` : ordre de frame figé, accès réels ⊆ déclarés, un écrivain par type (1.1 à 1.3).
- `App/HeadlessSimulation.test.ts` : la simulation tourne sans charger Pixi (1.12).
- Pose : deux poses sur la même case dans la même frame (3.1).
- Stamina : débit exactement une fois, remboursement sur échec de phase (4.1).
- Cartes : `play-card` refusée si la carte n'est pas dans la main du joueur ou si le coût réel dépasse la stamina ; texte de règle égal à la valeur de config ; coût de carte créée identique par les deux chemins (5.2, 5.7).
- DevTools : réglage initial à `true` affiché coché (8.1).

Contrôle en jeu après les lots 3 à 5 (`npm run dev` dans `apps/game`) : jouer une carte, vérifier le débit de stamina et le retrait de la main ; viser hors portée et vérifier que le refus s'affiche ; vider la carte depuis le panneau de dev.

## Exécution

État au 22 décembre 2026 : étape A et lots 0 à 9 exécutés. Vérifications finales : 57 fichiers de test, 567 tests verts ; `eslint`, `check:cycles`, `tsc` et `vite build` sans erreur. Rien n'est commité.

Chaque feature a son contrat : `Core/README.md`, `Attributes/README.md`, `Map/README.md`, `Player/README.md`, `Cards/README.md`, `Plants/README.md` (avec `LIFECYCLE.md` et `BIRTH_COMPETITION.md`, déplacés depuis `Map/`), `Weather/README.md`, `DevTools/README.md`, `Season/README.md`.

### Écarts au plan

| Étape | Prévu | Fait | Pourquoi |
|---|---|---|---|
| 1.2, 2.3, 4.5, 7.2, 9.1 | `after` vers un système d'une autre feature | étapes nommées de `PreSimulation` (`PreSimulationStage` : `Clock`, `Step`, `Environment`, `Upkeep`, `Commands`) ; `after` / `before` à l'intérieur d'une étape | un `after` vers une feature qu'on ne requiert pas crée une dépendance d'import ; l'étape donne l'ordre sans la créer |
| 1.6 | `SimulationStepResource { cycle, active }` | plus `steppedCycle`, et un système `core.simulation-step` distinct de l'horloge | la porte de pas reste testable sans horloge (`installSimulationStep`) |
| 1.11 | `defineUiEvents` | `defineFrameEvents`, pour les intentions et pour les faits | la même file sert aux faits publiés par une feature (`MapFacts`, `CardFacts`) |
| 1.14 | supprimer `Controls.setBinding` | conservé | seuls ses tests l'appellent : il reste à le brancher (écran de réglages) ou à le supprimer |
| 3.2, 5.2 | `map.placement` appelle `placeCells`, puis disparaît | `map.placement` et `MapCommandQueue` supprimés ; `placeCells` est le seul chemin de pose | une file sans autre émetteur que Cards n'avait plus de raison d'être |
| 3.7 | système d'entrée Map qui émet une commande `clear-map` | `map.clear` lit directement l'intention `map:clear` et publie le fait `map:cleared` ; `cards.selection-reset` y réagit | une commande intermédiaire sans second émetteur |
| 3.8 | `main.ts`, extraction, `view.ts` | `registerMapFeature` (autorité), `registerMapExtraction` (client sans Pixi), `registerMapView` | même découpage, trois points d'entrée nommés |
| 4.1 | fonctions `canSpendStamina` / `spendStamina` | façade `StaminaLedgerResource { canSpend, spend }` | l'accès passe par une ressource déclarée en `writes`, vérifiable par le contrat de frame |
| 5.2, 5.3 | système `cards.play` | `cards.commands`, qui applique `play-card`, `create-card` et `set-rules` | une file, un système, un ordre d'arrivée |
| 5.6 | `GridPattern` résolu à la construction | `createBirthShapePattern(shapeId, essence): GridPattern` ; classe abstraite `Pattern` supprimée | — |
| 5.7 | source unique des familles créables et des essences gratuites | inchangé dans le code : les deux chemins lisent déjà `ESSENCE_DEFINITIONS` ; l'égalité des coûts est figée par un test | pas de doublon réel à retirer |
| 5.7 | — | `MUSHROOM_SPROUT_REPRODUCTION_POINTS` dans `shared/contracts/Essence.ts`, lu par l'essence et par le texte de sa carte | dernier nombre en dur d'un texte de règle |
| 6.6 | état en union discriminée | fait, avec un changement de contenu : une suite de naissances porte un `id` et devient une définition de catalogue ; la cellule ne garde que `{ kind: "sequence-cursor", cursor }`. La définition intégrée `relative-birth-sequence`, jamais lue, et `stateBehaviorId` sont supprimés | la configuration se lit dans la définition |
| 6.7 | fusion des deux vocabulaires | fait : `shared/contracts/Behavior.ts` porte l'unique `BehaviorDefinition` ; les cartes déclarent `kind` (`lifecycle.effects`, `lifecycle.formation-heal`, `cell.modifiers`, `cell.relative-sequence`, `cell.passive`) ; `onCycle.every` devient obligatoire ; la traduction `toBehaviorDefinition` disparaît | une carte ne peut donner que les comportements `CellBehaviorDefinition` ; `validateCellBehaviorDefinition` refuse les règles d'évolution et de météo |
| 7.1 | intention `weather:override` | lue par `weather.publish` lui-même ; une demande non finie est refusée (l'override précédent reste) au lieu de lever une exception | une demande invalide ne doit pas arrêter la frame |
| 8.2 | vitesse par intention Core | `SimulationControlEvents` (`simulation:set-speed`), appliquée et bornée par `core.game-clock` | — |
| 8.3 | priorité 900 remplacée par un `after` | priorité retirée sans `after` | après la séparation extraction / rendu, la phase `Render` suffit |

### Reportés, comme prévu

- 2.6 : index `lifeId → EntityId` et bases d'attributs pilotées par table.
- Contrôle en jeu (`npm run dev`) : non fait. Le bandeau de refus d'une carte et le panneau de debug réécrit ne sont vérifiés que par les tests et le typage.
