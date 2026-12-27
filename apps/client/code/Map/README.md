# Map

La grille, les cellules vivantes qui l'occupent et les spores posés sur ses
cases libres, tels que le client les tient et les montre : où ils sont, à qui
ils sont, et ce que le joueur en voit (caméra, survol, infobulle, overlays de
diagnostic). Les clés lues par
les autres features sont dans
`apps/client/code/Core/Contracts/Cell.contract.ts`.

Le monde du client est une réplique : aucune règle n'y tourne. Poser un
motif, vider la carte, faire vivre et mourir les cellules sont des décisions
du moteur du serveur (`apps/server/src/engine/`, voir « Règles » plus bas).

## Où vit quoi

| Fichier   | Porte                                                                                 | Appelée par                                                                   |
| --------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `main.ts` | `installMapState(world, width, height, kind?)`                                        | `installGameState` (`apps/client/code/App/installGameState.ts`)               |
| `main.ts` | `registerMapExtraction(runtime, config)`                                              | `registerClient` (`apps/client/code/App/registerClient.ts`)                   |
| `view.ts` | `registerMapView(runtime, config)`, après `registerCoreView` et avant les autres vues | `registerGamePresentation` (`apps/game/code/App/registerGamePresentation.ts`) |

`main.ts` ne charge pas Pixi : seul `view.ts` enregistre les renderers
(`Rendering/`). Dans ce document, un chemin relatif part de ce dossier ; les
autres sont donnés depuis la racine du dépôt.

L'affichage Pixi de la feature est dans `apps/game/code/Map/` : `view.ts`,
`Rendering/`, les `*Render.system.ts` et les `*View.resource.ts` cités ici se
lisent depuis ce dossier-là. Tout le reste tourne sans affichage, et sert tel
quel à un autre affichage : celui de `apps/game-v2/code/Map/`, en volume, a
son propre `README.md`.

## Ce que la feature possède

État de la carte, refait depuis les trames. Son seul écrivain est
`net.replication-apply`
(`apps/client/code/Net/Systems/ReplicationApply.system.ts`), par le port de
réplication de Map : `restoreCells` pour une trame complète,
`applyCellChanges` pour un delta (`Storage/CellReplication.ts`).

| État                                                                      | Rôle                                                                                      | Écrivain                                                                                                      |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `LivingCellTag`, `GridPositionComponentType`, `LifeIdentityComponentType` | une cellule existe, ici, sous cette identité                                              | port de réplication, à l'apparition de la cellule                                                             |
| `OwnershipComponentType`, `RotationComponentType`                         | à qui elle est, dans quel sens                                                            | port de réplication ; remplacés en bloc quand la cellule change                                               |
| `CellGridResource`                                                        | dimensions de la carte et grille de la partie (`geometry` : cases carrées ou hexagonales) | fixé au lancement (`installMapState`)                                                                         |
| `CellSpatialResource`                                                     | case → entité                                                                             | port de réplication                                                                                           |
| `CellRevisionResource`, `CellChangeLogResource`                           | signalement de ce qui a changé, pour le rendu                                             | port de réplication ; `map.render-extraction` y signale croissance et attributs changés, puis vide le journal |
| `SporesResource`                                                          | spores de la carte, par index de case                                                     | port de réplication (`restoreSpores`, `applySporeChanges`, `Storage/SporeReplication.ts`)                     |
| `WaypointsResource`                                                       | waypoint connu de chaque joueur : seulement celui du joueur local                         | port de réplication (`applyWaypoints`, `Storage/WaypointReplication.ts`)                                      |
| `CellCommandGatewayResource`                                              | service : apparition et disparition d'une cellule                                         | —                                                                                                             |
| `MapUiEvents`                                                             | intentions `map:clear` et `map:set-waypoint`                                              | l'interface et `map.waypoint-input` ; lues par `net.command-uplink`                                           |
| `MapFacts`                                                                | fait `map:cleared`                                                                        | `net.replication-apply`, qui republie le fait reçu du serveur                                                 |

`net.replication-apply` déclare ses écritures de cellules sous la façade
`CellCommandGatewayResource` (`apps/tests/App/serviceCoverage.ts`).

État du joueur local, dans `Resources/` :

| État                                         | Rôle                                                                   | Écrivain                                                       |
| -------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------- |
| `MapCameraResource`                          | point visé et zoom                                                     | `map.camera-input`, ou `map.orbit-camera-input`                |
| `MapOrbitResource`                           | caméra en orbite : angle, glissement, cadrage de départ                | `map.orbit-camera-input`                                       |
| `MapPickingResource`                         | la visée : quelle case est sous un point de l'écran                    | `flatPicking` à l'installation ; un affichage la remplace      |
| `MapViewportResource`                        | taille d'une case, affichage (`display`), échelle et origine à l'écran | `map.grid-layout`                                              |
| `HoveredGridCellResource`                    | case sous le pointeur, ou aucune                                       | `map.hover-input`                                              |
| `MapExtractionResource`                      | cellules à redessiner                                                  | `map.render-extraction` ; `map.render` consomme la mise à jour |
| `SporesExtractionResource`                   | spores à dessiner, à la couleur de leur équipe                         | `map.spores-extraction`                                        |
| `SeedRangeExtractionResource`                | cases à portée de semis, libres et occupées                            | `map.seed-range-extraction`                                    |
| `TileInfoExtractionResource`                 | infobulle de la case survolée                                          | `map.tile-info-extraction`                                     |
| `WaypointExtractionResource`                 | marqueur du waypoint du joueur sélectionné, à la couleur de son équipe | `map.waypoint-extraction`                                      |
| `MapDebugOverlaysResource`                   | overlays de diagnostic activés                                         | `map.debug-overlay-extraction`                                 |
| `MapViewResource`, `MapOverlayLayerResource` | renderers Pixi et calque d'overlay (`view.ts`)                         | `registerMapView` ; systèmes de rendu de Map                   |

Une cellule est composée à son apparition : Map pose position, propriétaire,
orientation et identité ; Plants décrit l'essence, les comportements et
l'âge (`plantCellReplicaComponents`) ; les bases de vie et de reproduction
sont celles d'Attributes (`restoreCellAttributeBases`).

`SporesResource` est le pendant de `state.board.spores` côté serveur : un
spore dit sa case, le joueur dont la plante l'a déposé et son équipe
(`SporeRecord`, `Types/Spore.type.ts`). Il ne change pas : il apparaît,
disparaît, ou est remplacé par un autre. Une cellule posée sur sa case
l'efface chez le serveur, qui l'annonce : le client ne le déduit pas.

## Identité

`lifeId` est l'identité stable d'une cellule, donnée par le moteur : c'est
elle que la trame porte (`CellRecord`), et par elle qu'Attributes adresse
les modificateurs d'une cellule. `EntityId` n'est qu'un identifiant local au
monde ECS du client : il ne sort jamais du processus.

## API publique

`main.ts` :

| Export                                                                                                                                | Usage                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `installMapState(world, width, height, kind?)`                                                                                        | grille, index, révision, journal, gateway, files d'événements                                                                            |
| `registerMapExtraction(runtime, config)`                                                                                              | état du joueur local, systèmes d'entrée et d'extraction                                                                                  |
| `restoreCells`, `applyCellChanges`                                                                                                    | port de réplication : refaire les cellules d'une trame                                                                                   |
| `restoreSpores`, `applySporeChanges`, `SporeRecord`, `SporeChanges`                                                                   | port de réplication : refaire les spores d'une trame                                                                                     |
| `SporesResource`, `SporesExtractionResource`                                                                                          | spores de la carte et ce que le rendu en dessine (lecture seule)                                                                         |
| `applyWaypoints`, `WaypointReplica`, `WaypointsResource`, `WaypointExtractionResource`                                                | port de réplication des waypoints, et ce que le rendu en dessine                                                                         |
| `MapUiEvents`, `MapIntentMap`                                                                                                         | demander de vider la carte                                                                                                               |
| `MapFacts`                                                                                                                            | savoir qu'elle l'a été                                                                                                                   |
| `MapViewportResource`, `HoveredGridCellResource`, `screenToGrid`                                                                      | traduire un pointeur en case                                                                                                             |
| `MapPickingResource`, `MapPicking`                                                                                                    | viser une case depuis un point de l'écran ; un affichage y installe sa propre visée                                                      |
| `MapOrbitResource`                                                                                                                    | angle de la caméra en orbite, lu par l'affichage qui la place                                                                            |
| `MapCameraResource`, `MapExtractionResource`, `TileInfoExtractionResource`, `SeedRangeExtractionResource`, `MapDebugOverlaysResource` | caméra et extractions, lues par les tests de boucle complète                                                                             |
| `MapConfig`, `MapViewConfig`                                                                                                          | taille d'une case, caméra (`camera` : `flat` ou `orbit`), placement de l'infobulle                                                       |
| `MapGridConfig`, `DEFAULT_GRID_WIDTH`, `DEFAULT_GRID_HEIGHT`                                                                          | dimensions de la carte, réexportées de `apps/shared/content/map/mapGrid.ts`                                                              |
| `MAP_SYSTEMS`                                                                                                                         | `gridLayout`, `orbitCameraInput`, `hoverInput`, `waypointInput`, `waypointExtraction`, `sporesExtraction` : s'ordonner par rapport à eux |
| `installMapResources`                                                                                                                 | état de la carte et état du joueur local d'un coup, pour un test                                                                         |

`view.ts` : `registerMapView` (renderers Pixi), `MapOverlayLayerResource`
(calque où Cards dessine au-dessus de la carte), `MapViewResource`.

## Règles

Elles sont dans le moteur du serveur, et ne sont pas redécrites ici :

| Règle                               | Fichier                                                                                                                                            |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| cellules et cases                   | `apps/server/src/engine/board/board.ts`                                                                                                            |
| géométrie d'une pose                | `apps/server/src/engine/board/placement.ts`                                                                                                        |
| portée de semis                     | `apps/server/src/engine/cards/seeding.ts`                                                                                                          |
| pose d'un motif par une carte       | `apps/server/src/engine/commands/playCard.ts`                                                                                                      |
| vider la carte                      | `apps/server/src/engine/commands/clearMap.ts`                                                                                                      |
| waypoint d'un joueur                | `apps/server/src/engine/board/waypoints.ts`, `apps/server/src/engine/commands/setWaypoint.ts`                                                      |
| spores : dépôt et germination       | `apps/server/src/engine/systems/spore.system.ts`, `apps/shared/content/spores.ts`                                                                  |
| vie, mort et naissance des cellules | [`LIFECYCLE.md`](../../../server/src/engine/plants/LIFECYCLE.md), [`BIRTH_COMPETITION.md`](../../../server/src/engine/plants/BIRTH_COMPETITION.md) |

Le client n'en garde que la couverture de la portée de semis d'une équipe
(`collectSeedRangeCoverage`, `Utilities/SeedRange.ts`), qu'il dessine en
permanence : elle ne décide d'aucune pose. L'extraction sépare les cases où
l'équipe peut semer (`freeCells`) de celles qu'une cellule occupe déjà
(`occupiedCells`) ; les deux listes ne se recoupent pas et couvrent ensemble
toute la portée. L'affichage à plat éclaircit les premières, l'affichage en
volume éclaire les deux.

## Systèmes et ordre

| Système                        | Phase                            | Rôle                                                                      |
| ------------------------------ | -------------------------------- | ------------------------------------------------------------------------- |
| `map.camera-input`             | Input, avant `map.grid-layout`   | déplace et zoome la caméra d'une carte à plat                             |
| `map.orbit-camera-input`       | Input, avant `map.grid-layout`   | caméra en orbite : tourne, zoome, déplace, vient regarder une case        |
| `map.grid-layout`              | Input                            | place la carte à l'écran                                                  |
| `map.hover-input`              | Input, après `map.grid-layout`   | case survolée, trouvée par la visée dans le repère de la frame            |
| `map.waypoint-input`           | Input, après `map.grid-layout`   | clic droit sur une case : demande d'y poser le waypoint, ou de le retirer |
| `map.render-extraction`        | RenderExtraction                 | cellules changées, pour le rendu                                          |
| `map.seed-range-extraction`    | RenderExtraction                 | cases à portée de semis de l'équipe du joueur, libres et occupées         |
| `map.spores-extraction`        | RenderExtraction                 | spores à dessiner, quand ils ont changé                                   |
| `map.tile-info-extraction`     | RenderExtraction                 | infobulle de la case survolée                                             |
| `map.waypoint-extraction`      | RenderExtraction                 | marqueur du waypoint, quand il a changé                                   |
| `map.debug-overlay-extraction` | RenderExtraction                 | overlays de diagnostic activés                                            |
| `map.render`                   | Render (vue)                     | dessine les cellules extraites                                            |
| `map.seed-range-render`        | Render (vue), après `map.render` | dessine la portée de semis                                                |
| `map.spores-render`            | Render (vue), après `map.render` | dessine les spores extraits                                               |
| `map.waypoint-render`          | Render (vue), après `map.render` | dessine le marqueur du waypoint                                           |
| `map.debug-overlay-render`     | Render (vue), après `map.render` | dessine les overlays et les flashs de chunks                              |
| `map.tile-info-render`         | Render (vue)                     | dessine l'infobulle                                                       |

L'ordre des systèmes sans Pixi est fixé par
`apps/tests/App/FrameContract.test.ts` ; ceux de la vue ne s'instancient pas
hors navigateur.

Vider la carte, de bout en bout : l'interface émet `map:clear` ;
`net.command-uplink` l'envoie en commande `clear-map`, que le serveur
n'accepte que s'il est de développement. Les cellules disparaissent par la
trame, comme toute autre mort, et `net.replication-apply` republie le fait
`map:cleared` dans `MapFacts`, que lit `cards.selection-reset`.

Le waypoint, de bout en bout : un clic droit sur une case de la carte
(`GAME_COMMANDS.placeWaypoint`) fait émettre `map:set-waypoint` par
`map.waypoint-input`, pour le joueur sélectionné ; sur la case où est déjà
son waypoint, la demande est de le retirer. `net.command-uplink` l'envoie en
commande `set-waypoint`. Rien n'est montré avant la réponse du serveur : le
waypoint revient par la trame (`WaypointsResource`), puis
`map.waypoint-extraction` en fait un marqueur, que `Rendering/Waypoint.renderer.ts`
trace par le `MapDisplay` de la partie. Un client ne reçoit que le waypoint de
son joueur : ceux des autres ne lui parviennent jamais.

L'infobulle d'une cellule qui est la tête d'une course vers un waypoint
(Sprout 2) dit où en est son attente (`RUN`), lue par `runnerBuffer`
(`apps/shared/content/runners.ts`) : la même lecture que le moteur.

L'infobulle d'une case vide dit le type du pickup qui s'y trouve
(`TileInfoView.pickup`), lu dans `PickupsResource` de Loots.

L'infobulle extraite (`TileInfoView`, `Types/TileInfo.type.ts`) ne porte aucune
phrase : le nom d'une essence et celui d'un modificateur sont des `Message`
(`apps/client/code/Core/I18n/Message.ts`) du contenu de jeu
(`essences.<id>.name`, `modifiers.<nom>.name`), le reste est en valeurs.
L'affichage compose ses lignes avec les phrases de l'espace `map`
(`apps/client/code/Core/I18n/locales/en/map.locales.en.json`, sous `tileInfo`).
Les lignes qui disent à qui est une cellule (`ownershipLines`) et celles d'un
modificateur (`modifierParts`) sont composées une fois pour les deux
affichages, dans `Utilities/TileInfoLines.ts`. De même, le score de
reproductibilité s'écrit par `formatReproductibilityScore`
(`Utilities/ReproductibilityScore.ts`).

Les extractions ne recalculent que si leur source a changé (révision de la
carte, cycle, case survolée, réglages). `map.render-extraction` vide aussi
le journal d'Attributes (`AttributeChangeLogResource`) pour redessiner une
cellule dont la vie a changé. La taille d'une cellule qui pousse se déduit
du cycle : c'est cette extraction qui la fait grandir à l'écran, sans que
la trame le signale.

Une cellule de l'équipe du joueur sélectionné a la couleur de son essence. Une
cellule adverse a la couleur de son équipe, avec au centre la même forme, plus
petite, à la couleur de son essence. Changer de joueur redessine donc toute la
carte.

Chaque cellule extraite (`CellVisualState`, `Types/Render.type.ts`) dit aussi
ce qu'elle est et à qui elle est, pour un affichage qui les montre
séparément :

| Champ              | Valeur                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `kind`             | `plant`, ou une fixture reconnue à son essence (`apps/shared/content/fixtures.ts`) : `spawn`, `sacred-tree`                          |
| `essenceColor`     | couleur de son essence, même quand `fillColor` est celle de son équipe                                                               |
| `teamColor`        | couleur de son équipe ; `null` quand elle n'est pas au catalogue des équipes                                                         |
| `behaviorDisplays` | icône et couleur des comportements qu'elle porte et qui se montrent (`createBehaviorDisplayReader`, Plants) ; vide s'il n'y en a pas |

### La visée

Quelle case est sous un point de l'écran : `MapPickingResource`
(`Resources/MapPicking.resource.ts`) le dit par `cellAt(x, y)`, `null` hors de
la carte. Le survol (`map.hover-input`), le waypoint (`map.waypoint-input`),
la pose d'une carte (`cards.play-input`) et le focus de la caméra passent
tous par elle, et ne savent rien de la façon dont la carte est projetée.

Par défaut la carte est à plat : `flatPicking` lit `MapViewportResource`
(`screenToGrid`). Un affichage qui la projette autrement remplace la
ressource par sa propre visée en enregistrant sa vue : celui de
`apps/game-v2` y met un lancer de rayon dans la scène.

### Caméra en orbite

`map.camera: "orbit"` (`MapConfig` ; `flat` par défaut) met
`map.orbit-camera-input` (`Systems/OrbitCameraInput.system.ts`) à la place de
`map.camera-input` et installe `MapOrbitResource` : la caméra tourne autour du
point visé de `MapCameraResource`, inclinée d'un angle fixe. C'est un réglage
du client, pas une règle : `withGameRules`
(`apps/client/code/App/GameConfig.ts`) le garde quand les règles arrivent.

| Geste (`GAME_COMMANDS`)                               | Effet                                                                                                    |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `rotateCameraLeft`, `rotateCameraRight` tenues        | tourne autour du point visé                                                                              |
| glisser le pointeur, `dragRotateCamera` tenu          | tourne aussi : tirer la carte vers la droite envoie la caméra à gauche                                   |
| `zoomCameraIn`, `zoomCameraOut` tenues, ou la molette | approche ou éloigne la caméra, entre `ORBIT_MIN_ZOOM` et `ORBIT_MAX_ZOOM`                                |
| `panCamera…` tenues                                   | déplace le point visé dans le sens où le joueur voit la carte, d'autant plus vite que la caméra est loin |
| `focusCamera` sur une case                            | la caméra glisse jusqu'au centre de la case (`MapOrbit.glideTo`) ; une touche de déplacement l'arrête    |

Le point visé reste sur la carte. Le mouvement suit le temps réel de la
frame, pas la vitesse de simulation.

Le clic de focus est le même bouton que la pose d'une carte. Tant qu'une
carte est sélectionnée (`PlacementAimResource.armed`,
`apps/client/code/Core/Contracts/Placement.contract.ts`, que Cards installe),
le clic est pour elle ; sans carte sélectionnée, il désigne la case à la
caméra, par la visée.

Au lancement, la caméra part à `ORBIT_INITIAL_ZOOM` et se place une seule
fois (`MapOrbit.framed`), dès que la carte est arrivée, face au point de
départ du joueur sélectionné (`SPAWN_FIXTURE`), sinon face à l'une de ses
cellules ; s'il n'en a aucune, elle reste au centre.

La géométrie est dans `Utilities/OrbitCamera.ts`, sans renderer : `orbitPose`
dit où est la caméra et ce qu'elle regarde, dans le repère du sol de
`MapDisplay` (`x` vers la droite de la grille, `z` vers le bas, `y` vers le
haut) ; `orbitScreenAxes` donne les directions du sol qui vont vers le haut et
vers la droite de l'écran. L'affichage n'a plus qu'à y poser sa caméra.

### Cases carrées ou hexagonales

La forme des cases est celle de la grille de la partie
(`CellGridResource.geometry.kind`, voir `apps/shared/content/map/grid.ts`).
Tout ce qui place ou dessine une case passe par l'affichage qui lui
correspond, un `MapDisplay` (`apps/client/code/Core/Display/MapDisplay.ts`) :
`squareDisplay` ou `hexDisplay`, choisi par `createMapDisplay` à
l'installation et rangé dans `MapViewportResource.display`. Il donne le
centre et le contour d'une case, la case sous un point, la taille de la carte
et son quadrillage ; les renderers, la souris (`screenToGrid`) et la caméra
n'ont pas d'autre géométrie. Il n'y a qu'un jeu de renderers pour les deux
formes.

Le point visé par la caméra se compte en colonnes et en lignes : leur pas à
l'écran est `MapDisplay.pitch`. Sur une carte hexagonale, les lignes sont
plus serrées que les colonnes et les lignes impaires sont décalées d'une
demi-case vers la droite.

La jauge de vie coupe la forme de la cellule à l'horizontale : la part vive
monte du bas. Une cellule qui pousse garde la forme de sa case, chaque bord
rentré de la même marge.

## Changements structurels

Les spores ne sont pas des entités : aucun changement de structure.

Pour les cellules, apparitions et disparitions seulement, toujours par
`CommandBuffer` :
`queueRestoreLivingCell` et `queueDespawnLivingCell`
(`Storage/LivingCellStorage.ts`). Le tampon est propre à la trame et
appliqué aussitôt (`apps/client/code/Net/Storage/Snapshot.ts`) : la trame
suivante peut modifier une cellule apparue dans celle-ci. L'index spatial
est réservé par `stageResourceMutation`, donc rendu si la trame échoue.

Dans un delta, les cases vidées passent d'abord. Une cellule déjà connue
(même `lifeId` sur la case) est alignée sur son nouvel état sans être
recréée ; une case occupée par une autre identité est vidée puis repeuplée.

## Dépendances

Core, Attributes (lecture des attributs, bases d'une cellule, journal des
changements), Plants (composition de la cellule, catalogue d'essences,
croissance) et le contenu partagé (`apps/shared/content/`). Map ne
connaît ni Cards ni Player : le joueur sélectionné et la carte qui prend le
clic de pose (`PlacementAimResource`) se lisent par les contrats de Core.
