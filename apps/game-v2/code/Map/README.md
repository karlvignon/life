# Map (affichage 3D)

La carte en volume : le sol, ce qui y vit, les spores, le waypoint, la
caméra, les overlays de diagnostic, et le panneau de la case survolée.
L'état (cellules, caméra, survol, extractions) est celui de
`apps/client/code/Map` ; ce dossier ne fait que le montrer, et dire au client
quelle case est sous le pointeur.

`registerMapView(runtime)` (`view.ts`) s'appelle après `registerCoreView` et
avant les autres vues ; elle rend ce que l'interface de la carte lit
(`MapUi`). Elle requiert une carte regardée en orbite
(`map.camera: "orbit"`), dont une case mesure une unité de la scène
(`map.cellSize: 1`, dans `main.tsx`).

## Ce qui est montré

| Quoi                                   | Où                                  | D'après                                                         |
| -------------------------------------- | ----------------------------------- | --------------------------------------------------------------- |
| une dalle par case                     | `Rendering/Ground.renderer.ts`      | `CellGridResource`, `MapDisplay`                                |
| dalles à portée de semis, éclairées    | `Rendering/Ground.renderer.ts`      | `SeedRangeExtractionResource` (`freeCells` et `occupiedCells`)  |
| dalle survolée, teintée                | `Rendering/Ground.renderer.ts`      | `HoveredGridCellResource`                                       |
| un cube par plante, sa barre de vie    | `Rendering/Cells.renderer.ts`       | `MapExtractionResource` (`kind`, `essenceColor`, `growthRatio`) |
| un arbre par plante de la famille tree | `Rendering/Cells.renderer.ts`       | `MapExtractionResource` (`familyId`), `TreeGenerator.ts`        |
| un champignon par plante mushroom      | `Rendering/Cells.renderer.ts`       | `MapExtractionResource` (`familyId`), `MushroomGenerator.ts`    |
| une fleur par plante flora             | `Rendering/Cells.renderer.ts`       | `MapExtractionResource` (`familyId`), `FlowerGenerator.ts`      |
| pastilles des comportements, au-dessus | `Rendering/BehaviorBadges.ts`       | `MapExtractionResource` (`behaviorDisplays`)                    |
| un cône par fixture                    | `Rendering/Cells.renderer.ts`       | `MapExtractionResource` (`kind`, `teamColor`)                   |
| trois petites sphères par spore        | `Rendering/Spores.renderer.ts`      | `SporesExtractionResource`                                      |
| anneau, mât et gemme du waypoint       | `Rendering/Waypoint.renderer.ts`    | `WaypointExtractionResource`                                    |
| place de la caméra, centre des ombres  | `Systems/MapCameraRender.system.ts` | `MapCameraResource`, `MapOrbitResource` (`orbitPose`)           |
| infos de la case survolée              | `components/tile-info-panel.tsx`    | `TileInfoExtractionResource`, publiée dans `MapUi.tileInfo`     |
| score de reproductibilité des plantes  | `Rendering/ScoreLabels.ts`          | `MapDebugOverlaysResource` (réglage de debug)                   |
| éclat des dalles réécrites             | `Rendering/Ground.renderer.ts`      | ce que `Cells.renderer` vient de réécrire (réglage de debug)    |

Un cube a la couleur de l'essence de sa plante et la taille de sa pousse ; sa
barre de vie, face à la caméra, a la couleur de son équipe. Un cône a la
couleur de l'équipe qui tient la fixture, clair tant que personne ne la
tient : petit pour un point de départ, grand pour un arbre sacré. Les tailles
sont des parts de la taille d'une case (`Rendering/CellShape.ts`), les
couleurs du décor sont dans `Rendering/MapPalette.ts`.

Les plantes de trois familles ne sont pas des cubes mais des formes dessinées
par le code, sans fichier : chacune est la recette d'un modèle Blender
(`blender/`), allégée, qui donne toujours la même forme pour une graine et
une pousse, à faces plates.

- **`tree`** (`Rendering/TreeGenerator.ts`, d'après
  `blender/arbre/build_tree.py`) : un tronc qui se tord en montant, trois
  branches, et un feuillage de la couleur de son essence, en trois teintes.
  D'abord une tige verte et ses premières feuilles ; la tige passe du vert à
  la couleur de l'écorce (`treeBarkAge`).
- **`mushroom`** (`Rendering/MushroomGenerator.ts`, d'après
  `blender/champignon/build_mushroom.py`) : un pied crème qui se tord, sa
  collerette, un chapeau taché de la couleur de son essence, ses lamelles
  dessous, puis deux petits champignons à côté du grand. D'abord un bouton
  pâle en boule, qui s'ouvre en ombrelle en prenant sa couleur
  (`mushroomCapAge`).

- **`flora`** (`Rendering/FlowerGenerator.ts`, d'après
  `blender/fleur/build_flower.py`) : une tige verte qui penche, trois grandes
  feuilles, et au bout des pétales de la couleur de son essence, en trois
  couches autour d'un cœur jaune. D'abord un bouton pâle serré comme une
  endive, qui grandit fermé puis s'ouvre par couches en prenant sa couleur
  (`flowerPetalAge`). Pétales et feuilles sont des lames sans épaisseur :
  leurs maillages se dessinent des deux côtés.

Ce que les trois partagent (`Rendering/PlantGeometry.ts`, et `PlantShape`
dans `Rendering/Cells.renderer.ts`) :

- La carte ne génère que quelques variantes de chaque forme, au lancement ;
  chaque case prend la sienne d'après son index, tournée et grandie à sa
  façon (`plantVariantOf`, `plantTwistOf`). Rien ne vient du serveur : deux
  joueurs voient la même plante sur la même case.
- Chaque variante existe à plusieurs stades de sa pousse. Une plante est
  dessinée au stade de sa pousse (`plantStageOf`) et change de maillage en la
  franchissant ; entre deux, elle grandit par sa taille, comme un cube.
- Une forme a deux maillages : le premier prend la couleur de la plante
  (feuillage, chapeau, pétales), le second celle que sa pousse lui donne ou
  les siennes (tronc ; pied, lamelles et taches ; tige, feuilles et cœur).
- Un budget de triangles par forme (`TREE_TRIANGLE_BUDGET`,
  `MUSHROOM_TRIANGLE_BUDGET`, `FLOWER_TRIANGLE_BUDGET`), que les tests vérifient.
- Sa barre de vie est au-dessus d'elle ; un arbre adulte dépasse sa case.

Pour donner une forme à une autre famille : un générateur qui rend ses
variantes et ses stades, ses règles (`PlantShapeRules`), et son entrée dans
`shapes`.

La pousse est continue à l'écran, alors que le jeu ne la compte qu'en cycles
entiers. À chaque frame, `map.render` fait avancer chaque plante vers sa
taille du cycle suivant (`nextGrowthRatio`), au rythme de la partie : elle est
adulte à l'écran quand elle le devient, et une partie en pause ne bouge plus.
Sa barre et ses pastilles montent avec elle. `Rendering/GrowthAnimation.ts`
tient ces tailles ; seules les plantes qui poussent sont réécrites.

## Pastilles des comportements

Au-dessus de la barre de vie, une pastille par comportement que la plante
porte et qui se montre : aujourd'hui, les pouvoirs de carte. Icône et couleur
sont déclarées par le comportement (`display`,
`apps/shared/content/behaviorDisplay.ts`) ; le dessin de l'icône vient de
Plants (`code/Plants/`).

- La ligne est placée depuis la barre dans le plan de l'écran : elle reste
  au-dessus sous tous les angles. Elle tient dans sa case, quitte à
  rétrécir, et montre `MAXIMUM_BEHAVIOR_BADGES` pastilles au plus
  (`Rendering/CellShape.ts`).
- Les icônes sont dans une seule texture (`Rendering/BehaviorIconAtlas.ts`),
  dessinée au lancement de la partie depuis leur SVG en texte, que
  `main.tsx` remet au jeu : la scène ne connaît ni React ni Lucide. Le jeu ne
  les attend pas ; d'ici là, les pastilles n'ont que leur couleur.

## Overlays de diagnostic

Trois réglages de debug (`DevSettingsResource`, que le panneau DevTools
écrit) changent ce que la carte montre :

- **Scores de reproductibilité** (`reproductibilityMapEnabled`) : le score de
  chaque plante est écrit sur elle, face à la caméra et par-dessus la scène
  (`Rendering/ScoreLabels.ts`). Un quadrilatère par caractère, dans un seul
  maillage instancié ; les chiffres viennent d'une petite police de points
  écrite dans le code (`Rendering/GlyphAtlas.ts`), sans fichier ni canevas.
  Un score trop long rétrécit pour tenir sur sa case.
- **Couleurs d'équipe** (`teamColorsEnabled`) : chaque cube, le feuillage
  de chaque arbre, le chapeau de chaque champignon et les pétales de chaque
  fleur prennent la couleur de leur équipe au lieu de celle de leur famille. L'extraction renvoie toute la
  carte quand le réglage change : `map.render` n'a qu'à le dire au renderer
  avant d'appliquer la mise à jour.
- **Cases réécrites** (`chunkRenderDebugEnabled`, posé au lancement par
  `devOptions.display.displayChunkRender`) : la dalle de chaque case que le
  rendu vient de réécrire prend un éclat qui s'éteint en
  `TILE_FLASH_DURATION_MS` (`Rendering/TileFlashes.ts`). La carte en volume
  n'a pas de blocs : c'est la case qui clignote, là où l'affichage Pixi fait
  clignoter son bloc.

`map.debug-overlay-render`, après `map.render`, dessine les scores extraits
et fait avancer les éclats.

## Règles

- **Aucune autre géométrie de case que `MapDisplay`.** La dalle est le
  contour de la case (`MapDisplay.outline`) extrudé
  (`Rendering/SlabGeometry.ts`), tout objet se pose sur `cellCenter`, la
  visée finit par `cellAt`. Carrées ou hexagonales, les cases n'ont qu'un jeu
  de renderers. Le sol est le repère de `MapDisplay` : son `x` est le `x` de
  la scène, son `y` en est le `z` ; le dessus des dalles est à la hauteur 0.
- **Rien n'est lu du monde ECS** : les systèmes de phase `Render`
  (`Systems/`) remettent les extractions aux renderers, et seulement quand
  leur révision a changé. Un delta de cellules ne réécrit que les cases qu'il
  nomme.
- **Des maillages instanciés** : un pour les dalles, un pour les cubes, un
  pour les cônes, deux par variante et par stade de chaque forme dessinée par
  le code, un pour les barres, un pour les spores. Un maillage qui n'a rien à montrer
  n'est pas dessiné. Les emplacements des cubes, des cônes et des
  formes sont tenus serrés (`Rendering/InstanceSlots.ts`) :
  une cellule qui meurt rend le sien, et la dernière instance vient dans le
  trou.
- **La visée est un lancer de rayon** (`Rendering/MapPicker.ts`), que la vue
  installe dans `MapPickingResource` à la place de la visée à plat. Le rayon
  part de la caméra par le point de l'écran : s'il touche un cube, un arbre, un champignon, une fleur ou un cône,
  c'est sa case qui est visée, même si le sol derrière est celui d'une
  voisine ; sinon c'est la case de la dalle qu'il atteint, ou aucune hors de
  la carte. Survol, waypoint, pose d'une carte et focus de la caméra passent
  tous par là.
- **La caméra ne décide de rien ici.** Elle est un état du client
  (`MapCamera`, `MapOrbit`), que ses entrées font bouger
  (`map.orbit-camera-input`) ; `map.camera-render` pose la caméra de la scène
  là où `orbitPose` la met, et la tient à jour pour la visée de la frame
  suivante. La visée lit la taille de l'écran que `map.camera-render` a vue
  en dernier (`MapView.screen`) : les systèmes d'entrée qui visent n'ont pas
  à la déclarer.
- **Le panneau de la case survolée ne prend pas le pointeur** (pas de
  `data-ui`) : le survoler ne fait pas perdre la case qu'il décrit.

## Tests

À côté de chaque fichier de `Rendering/`, sans carte graphique : les
géométries, les maillages instanciés et le lancer de rayon tournent sous
Node. `SlabGeometry`, `Ground.renderer` et `MapPicker` ont une suite commune
aux cases carrées et hexagonales. `TileFlashes`, `GrowthAnimation`,
`GlyphAtlas` et `ScoreLabels` ont la leur. La vue entière, menée par les entrées du
joueur, est dans `apps/tests/App/GameV2.integration.test.ts`.
