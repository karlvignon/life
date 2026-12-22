# Plants

Les règles du vivant : quelles cellules naissent, poussent, agissent et
meurent à chaque pas de simulation. Le vocabulaire (essences, comportements,
formes de naissance, durées de pousse) est dans `apps/shared/contracts` :
cartes, essences et simulation déclarent et lisent les comportements dans la
même forme (`Behavior.ts`), sans traduction.

Règles détaillées : `LIFECYCLE.md` (naissance, effets, mort) et
`BIRTH_COMPETITION.md` (qui obtient une case disputée).

## Ce que la feature possède

| État                                                | Rôle                                              | Écrivain                                            |
| --------------------------------------------------- | ------------------------------------------------- | --------------------------------------------------- |
| `EssenceRef`                                        | essence de la cellule                             | à la naissance (`plantCellComponents`)              |
| `BehaviorSet`                                       | comportements portés, avec leur budget d'héritage | à la naissance ; `placeCells` sur une case reprise  |
| `LifecycleState`                                    | cycle de naissance, d'où se déduit la pousse      | à la naissance                                      |
| `NewbornTag`                                        | effets de naissance pas encore exécutés           | posé à la naissance, retiré par `plants.lifecycle`  |
| `DyingTag`                                          | condamnée pendant ce pas                          | `plants.generation-merge`, `plants.weather-effects` |
| `EssenceCatalogResource`, `BehaviorCatalogResource` | définitions, immuables                            | fixées au lancement                                 |
| `PlantsBalanceResource`                             | formes de naissance et durées de pousse           | fixées au lancement                                 |
| `EvolutionPipelineResource` (privée)                | données d'un pas, passées d'un système au suivant | les systèmes Plants, dans l'ordre                   |

Plants ne possède ni la vie ni la reproductibilité d'une cellule : ce sont
des attributs, lus et modifiés par le moteur d'Attributes. Elle lui fournit
les modificateurs innés d'une cellule par le port `InnateModifierSource`.

`DyingTag` a deux écrivains, et c'est voulu : poser un tag deux fois revient
à le poser une fois. L'évolution et la météo condamnent sans se coordonner ;
`plants.lifecycle` seul exécute les effets de mort et détruit la cellule.

## API publique (`main.ts`)

| Export                                                  | Usage                                                                 |
| ------------------------------------------------------- | --------------------------------------------------------------------- |
| `registerPlantsFeature(runtime, options)`               | catalogues, équilibrage, pipeline                                     |
| `plantCellComponents`, `plantCellBehaviors`             | ce que Plants apporte à une cellule ; Map les pose sans les connaître |
| `createCellGrowthReader`, `effectiveReproductionPoints` | où en est la pousse d'une cellule                                     |
| catalogues, clés de composants, `toBehaviorInstance`    | lecture par Map, Cards et les tests                                   |

Plants n'a pas de vue.

## Le pas de simulation

Tous les systèmes sont en phase Simulation et ne tournent que pendant la
frame qui exécute un cycle (`runIf: simulationStepActive`), sauf
`plants.lifecycle`, qui traite aussi à chaque frame les nouveau-nés et les
cellules qu'un attribut a vidées de leur vie.

| Ordre | Système                       | Rôle                                                                      |
| ----- | ----------------------------- | ------------------------------------------------------------------------- |
| 1     | `plants.evolution`            | fige l'état des cellules, calcule la génération suivante par essence      |
| 2     | `plants.growth`               | cellules arrivées à taille adulte : leurs modificateurs innés agissent    |
| 3     | `plants.birth-competition`    | départage les naissances qui visent la même case                          |
| 4     | `plants.behavior-inheritance` | comportements transmis aux naissances acceptées                           |
| 5     | `plants.generation-merge`     | coûts de reproduction, naissances, condamnations (`DyingTag`)             |
| 6     | `plants.weather-effects`      | dégâts et soins de la météo ; condamne les cellules laissées sans vie     |
| 7     | `plants.lifecycle`            | effets de cycle, de naissance et de mort, en cascade ; détruit les mortes |

Chaque système déclare le précédent en `after` (`SystemNames.ts`). Deux
points de synchronisation (`flushCommandsBefore`) : avant la météo, pour
qu'elle voie les naissances et les condamnations du pas ; avant le cycle de
vie, pour qu'il voie celles de la météo.

## Changements structurels

- Naissance et mort : par `CellCommandGatewayResource`, donc par le
  `CommandBuffer`. Plants ne crée ni ne détruit d'entité elle-même.
- `DyingTag` et `NewbornTag` : posés et retirés par `CommandBuffer`. Une pose
  de tag par mort, une par naissance.

## Systèmes minces, règles pures

Les règles sont des fonctions sans monde ECS, testées seules. Celles d'un pas
d'évolution ont un fichier chacune dans `Behaviors/Evolution/` :
`GenerationComputation` (ce que chaque essence propose), `BirthCompetition`
(qui obtient une case disputée), `BehaviorInheritance` (ce que reçoit le
nouveau-né), `GenerationMerge` (qui occupe quelle case après le pas),
`RelativeSequence` (suite de naissances) ; `EvolutionTypes` porte les données
qu'elles s'échangent. S'y ajoutent `Behaviors/Lifecycle/LifecycleEffects.ts`
(effets d'un hook), `Behaviors/Weather/WeatherEffects.ts` et
`Utilities/CellGrowth.ts`.
`Behaviors/Lifecycle/LifecycleResolution.ts` applique les effets en cascade ;
l'ensemble des cellules tuées pendant une résolution est une valeur locale à
l'exécution, pas un état du monde.

## Comportements : définition et progression

Une définition de comportement (`BehaviorCatalogResource`) porte toute la
configuration et ne change jamais. Une cellule ne porte qu'une
`BehaviorInstance` : l'identifiant de la définition, le budget d'héritage qui
lui reste et, si le comportement progresse, sa progression (`BehaviorState`,
aujourd'hui le curseur d'une suite de naissances). `toBehaviorInstance` crée
l'instance de départ d'une cellule posée depuis une carte ; l'héritage fait
avancer la progression (`inheritBehaviorState`).

Le catalogue réunit les comportements intégrés
(`Definitions/catalogs/builtinBehaviors.ts`) et ceux que déclare le contenu
des cartes ; il valide et fige chaque définition à sa construction.

## Dépendances

Core, Attributes (lecture et application des effets). Plants ne connaît ni
Map, ni Cards, ni Player : elle agit sur les cellules par le gateway.
