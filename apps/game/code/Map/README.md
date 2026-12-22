# Map

La grille et les cellules vivantes qui l'occupent : où elles sont, à qui
elles sont, comment elles naissent et meurent. Les clés lues par les autres
features sont dans `Core/Contracts/Cell.contract.ts`, avec la table de qui
écrit quoi.

## Ce que la feature possède

Simulation (ce qu'un serveur fait tourner) :

| État                                            | Rôle                                          | Écrivain                                    |
| ----------------------------------------------- | --------------------------------------------- | ------------------------------------------- |
| `LivingCellTag`, `GridPosition`, `LifeIdentity` | une cellule existe, ici, sous cette identité  | gateway de cellule, à la naissance          |
| `Ownership`, `Rotation`                         | à qui elle est, dans quel sens                | gateway ; `placeCells` sur une case reprise |
| `CellGridResource`                              | dimensions de la carte                        | fixé au lancement                           |
| `CellSpatialResource`                           | case → entité                                 | gateway                                     |
| `CellCommandGatewayResource`                    | service : seul chemin de naissance et de mort | —                                           |
| `CellRevisionResource`, `CellChangeLogResource` | signalement de ce qui a changé                | toute règle qui change une cellule          |
| `LifeIdSequenceResource` (privée)               | prochain `lifeId`                             | gateway                                     |
| `MapUiEvents`, `MapFacts`                       | intention `map:clear`, fait `map:cleared`     | l'interface ; `map.clear`                   |

Client (sans Pixi, mais sans objet côté serveur) : `MapCameraResource`,
`MapViewportResource`, `HoveredGridCellResource`, et les extractions lues par
le rendu (`MapExtractionResource`, `TileInfoExtractionResource`,
`MapDebugOverlaysResource`).

Une cellule est composée à la naissance : Map pose position, propriétaire,
orientation et identité ; Plants décrit l'essence, les comportements et
l'âge (`plantCellComponents`) ; les bases de vie et de reproduction sont
celles d'Attributes.

## Identité

`lifeId` est l'identité stable d'une cellule, la même d'une machine à
l'autre : c'est elle qu'on sérialise, et par elle qu'Attributes adresse les
modificateurs d'une cellule. `EntityId` n'est qu'un identifiant local au
monde ECS : il ne sort jamais du processus.

## API publique

`main.ts` (simulation) :

| Export                                    | Usage                                                           |
| ----------------------------------------- | --------------------------------------------------------------- |
| `registerMapFeature(runtime, config)`     | grille, index, gateway, `map.clear`                             |
| `registerMapExtraction(runtime, config)`  | part cliente : caméra, survol, extractions                      |
| `placeCells(world, commands, request)`    | pose un motif en entier ou pas du tout, et répond tout de suite |
| `validateSeeding(world, cells, template)` | la règle d'une pose de joueur, sans rien modifier               |
| `MapUiEvents`, `MapFacts`                 | demander de vider la carte ; savoir qu'elle l'a été             |
| `screenToGrid`, ressources clientes       | traduire un pointeur en case                                    |
| `MAP_SYSTEMS`                             | noms de systèmes, pour s'ordonner par rapport à eux             |

`view.ts` : `registerMapView` (renderers Pixi), `MapOverlayLayerResource`.

Naissance et mort d'une cellule par une règle de simulation passent par
`CellCommandGatewayResource` (Core), pas par un import de Map.

## Poser des cellules

`placeCells` est un service synchrone : l'appelant a besoin de la réponse
pour décider de la suite (débiter, retirer une carte). Map revalide tout —
géométrie, règles de semis, données de chaque cellule — et ne croit rien de
ce qu'affirme la demande.

- Une case vide reçoit une cellule ; une case vivante de la même essence
  change de propriétaire, d'orientation et de comportements.
- Tout passe par le `CommandBuffer` de l'appelant : la pose vaut à la fin de
  la phase et s'annule avec elle.
- La case est réservée dans l'index dès la demande : une seconde pose de la
  même frame sur la même case est refusée (`occupied-pending`).

Refus possibles (`PlacementRejection`) : `empty-placement`,
`duplicate-position`, `out-of-bounds`, `essence-conflict`,
`occupied-pending`, `missing-player`, `out-of-seed-range`.

## Systèmes et ordre

| Système                                                          | Phase                           | Rôle                                      |
| ---------------------------------------------------------------- | ------------------------------- | ----------------------------------------- |
| `map.camera-input`                                               | Input                           | déplace et zoome la caméra                |
| `map.grid-layout`                                                | Input, après la caméra          | place la carte à l'écran                  |
| `map.hover-input`                                                | Input, après le placement       | case survolée, dans le repère de la frame |
| `map.clear`                                                      | PreSimulation, étape `Commands` | vide la carte, publie `map:cleared`       |
| `map.render-extraction`                                          | RenderExtraction                | cellules changées, pour le rendu          |
| `map.tile-info-extraction`                                       | RenderExtraction                | infobulle de la case survolée             |
| `map.debug-overlay-extraction`                                   | RenderExtraction                | overlays de diagnostic activés            |
| `map.render`, `map.debug-overlay-render`, `map.tile-info-render` | Render (vue)                    | dessinent les extractions                 |

Les extractions ne recalculent que si leur source a changé (révision de la
carte, cycle, case survolée, réglages).

## Changements structurels

Naissances et morts seulement, toujours par `CommandBuffer`
(`queueSpawnLivingCell`, `queueDespawnLivingCell`). L'index spatial est
réservé par `stageResourceMutation`, donc rendu si la phase échoue. Vider la
carte détruit les cellules puis remet Attributes à zéro par son service
(`clearAttributes`).

## Dépendances

Core, Attributes (lecture des attributs, remise à zéro), Plants (composition
de la cellule, catalogue d'essences). Map ne connaît ni Cards ni Player.

Règles de vie et de naissance des cellules : voir `Plants/LIFECYCLE.md` et
`Plants/BIRTH_COMPETITION.md`.
