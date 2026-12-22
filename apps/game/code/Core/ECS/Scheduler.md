# Fonctionnement du `Scheduler`

Le `Scheduler` orchestre l'exécution des systèmes ECS pendant un cycle du jeu.
Il détermine leur ordre, leur fournit un contexte commun et applique les
commandes structurelles à la fin de chaque phase.

## Responsabilités

Le `Scheduler` est responsable de :

- l'enregistrement des systèmes ;
- la validation de leur configuration ;
- leur classement par phase, priorité et dépendances ;
- la détection des dépendances inconnues ou cycliques ;
- l'exécution des systèmes dans un ordre déterministe ;
- la validation ou l'abandon du `CommandBuffer` de chaque phase.

Il ne contient aucune règle métier. Celles-ci restent dans les implémentations
de `System`.

## Contrat d'un système

Chaque système enregistré implémente l'interface `System` définie dans
`System.ts` :

```ts
interface System {
  readonly name: string;
  readonly phase: SystemPhase;
  readonly priority?: number;
  readonly reads?: readonly AccessType[];
  readonly writes?: readonly AccessType[];
  readonly after?: readonly string[];
  readonly before?: readonly string[];
  readonly flushCommandsBefore?: boolean;
  runIf?(world: World): boolean;
  execute(context: SystemContext): void;
}
```

- `name` identifie le système et doit être unique.
- `phase` indique l'étape du cycle pendant laquelle il s'exécute.
- `priority` affine l'ordre au sein d'une phase. La valeur la plus basse passe
  en premier.
- `after` contient les noms des systèmes qui doivent déjà avoir été exécutés.
- `before` contient les noms des systèmes qui doivent être exécutés ensuite.
- `reads` et `writes` documentent les composants ou ressources consultés et
  modifiés.
- `flushCommandsBefore` crée un point de synchronisation : les commandes
  différées par les systèmes précédents de la phase sont appliquées avant
  l'exécution de celui-ci, au lieu d'attendre la fin de la phase.
- `runIf` est une condition d'exécution : si elle renvoie `false`, le système
  est sauté pour cette frame, son `flushCommandsBefore` compris.
- `execute` contient le traitement du système.

`reads` et `writes` n'influencent pas l'ordonnancement. Ils sont en revanche
vérifiés en test : voir « Accès déclarés » plus bas.

## Ordre des phases

Un appel à `run(world)` parcourt toujours les phases dans cet ordre :

1. `Input`
2. `PreSimulation`
3. `Simulation`
4. `PostSimulation`
5. `RenderExtraction`
6. `Render`

Une dépendance peut relier deux systèmes appartenant à la même phase ou aller
vers une phase ultérieure. Elle ne peut pas contredire cet ordre. Par exemple,
un système `Input` ne peut pas déclarer qu'il s'exécute après un système
`Render`.

## Ordonner entre features

Trois moyens, du plus fort au plus faible :

1. La **phase**, pour tout ce qui se décrit par une étape de la frame.
2. `after` / `before`, pour un ordre requis entre deux systèmes précis. Le
   nom visé doit être enregistré, sinon la compilation échoue : on ne les
   utilise donc qu'à l'intérieur d'une feature, ou vers une feature dont on
   dépend déjà. Chaque feature exporte ses noms (`CORE_SYSTEMS`,
   `MAP_SYSTEMS`, `SEASON_SYSTEMS`, `WEATHER_SYSTEMS`) : on importe la
   constante, on ne recopie pas la chaîne.
3. Une **étape nommée** de `PreSimulation`, pour se placer sans nommer une
   feature dont on ne dépend pas. `PreSimulationStage`
   (`Core/Contracts/Simulation.contract.ts`) est la seule source de priorités
   hors de Core :

   | Étape         | Contenu                                           |
   | ------------- | ------------------------------------------------- |
   | `Clock`       | l'horloge avance, le cycle courant est connu      |
   | `Step`        | la porte de pas décide si ce cycle reste à jouer  |
   | `Environment` | saison puis météo du cycle                        |
   | `Upkeep`      | récupérations et expirations                      |
   | `Commands`    | commandes des joueurs, avant le pas de simulation |

Une priorité numérique libre (`30`, `-90`…) n'est permise qu'aux bornes de
frame de Core. `App/FrameContract.test.ts` fige l'ordre complet de la
simulation et échoue si une feature déclare un nombre hors de ces étapes.

## Pas de simulation

La simulation avance par cycles, moins souvent que les frames. `Core` possède
`SimulationStepResource { cycle, active, steppedCycle }` :

- `core.game-clock` est le seul producteur de `cycle` ;
- `core.simulation-step` (la porte) met `active` à vrai pendant exactement
  une frame par cycle ;
- un système qui ne travaille qu'une fois par cycle déclare
  `runIf = simulationStepActive` au lieu de comparer des cycles lui-même.

Un test qui assemble des features sans Core appelle
`installSimulationStep(runtime)`, pose `cycle` à la main puis fait tourner une
frame.

## Enregistrement

`addSystem(system)` ajoute un système au registre et retourne le `Scheduler`
afin de permettre les appels chaînés :

```ts
const scheduler = new Scheduler()
  .addSystem(inputSystem)
  .addSystem(simulationSystem)
  .addSystem(renderSystem);
```

L'enregistrement échoue immédiatement si :

- un autre système porte déjà le même nom ;
- la phase est inconnue ;
- la priorité fournie n'est pas un nombre fini.

L'ajout d'un système invalide l'ordre précédemment calculé.

## Compilation de l'ordre d'exécution

L'ordre est compilé à la demande lors du premier appel à
`getExecutionOrder()` ou `run()`. Le résultat est ensuite conservé jusqu'au
prochain `addSystem()` ou `clear()`.

La compilation procède ainsi :

1. indexer les systèmes par leur nom ;
2. convertir `after` et `before` en arêtes d'un graphe orienté ;
3. vérifier que chaque dépendance désigne un système enregistré ;
4. vérifier qu'aucune arête ne remonte vers une phase antérieure ;
5. effectuer un tri topologique ;
6. départager les systèmes disponibles selon leur phase, leur priorité, puis
   leur ordre d'enregistrement.

Les déclarations suivantes produisent toutes les deux l'ordre `a`, puis `b` :

```ts
const a = {
  name: "a",
  phase: SystemPhase.Simulation,
  before: ["b"],
  execute() {},
};

const b = {
  name: "b",
  phase: SystemPhase.Simulation,
  after: ["a"],
  execute() {},
};
```

Une dépendance vers un nom inconnu ou un cycle comme `a -> b -> a` provoque
une erreur de compilation.

## Exécution d'un cycle

Pour chaque phase, `run(world)` :

1. crée un nouveau `CommandBuffer` à partir du `World` ;
2. construit un `SystemContext` partagé par les systèmes de la phase ;
3. exécute ces systèmes dans l'ordre compilé ;
4. appelle `commands.flush()` si tous les systèmes réussissent ;
5. appelle `commands.discard()` et propage l'erreur si un système ou le flush
   échoue.

```mermaid
flowchart TD
    A["scheduler.run(world)"] --> B["Compiler l'ordre des systèmes"]
    B --> C["Phase suivante"]
    C --> D["Créer le CommandBuffer de la phase"]
    D --> E["Construire le SystemContext<br/>{ world, commands }"]
    E --> F["Exécuter le premier système"]
    F --> G{"Exécution réussie ?"}
    G -- Non --> H["commands.discard()"]
    H --> I["Propager l'erreur<br/>et arrêter le cycle"]
    G -- Oui --> J{"Autre système<br/>dans cette phase ?"}
    J -- Oui --> K["Exécuter le système suivant"]
    K --> G
    J -- Non --> L["commands.flush()"]
    L --> M{"Flush réussi ?"}
    M -- Non --> H
    M -- Oui --> N{"Autre phase ?"}
    N -- Oui --> C
    N -- Non --> O["Cycle terminé"]
```

Les phases parcourues par la boucle sont :

```mermaid
flowchart LR
    Input --> PreSimulation --> Simulation --> PostSimulation
    PostSimulation --> RenderExtraction --> Render
```

Pseudo-code simplifié :

```ts
for (const phase of SYSTEM_PHASES) {
  const commands = world.commands();

  try {
    for (const system of orderedSystemsInPhase(phase)) {
      system.execute({ world, commands });
    }
    commands.flush();
  } catch (error) {
    commands.discard();
    throw error;
  }
}
```

Chaque phase possède donc son propre buffer. Les commandes produites pendant
une phase deviennent visibles à la phase suivante, mais pas immédiatement
pendant la phase courante.

Par exemple, une entité créée avec `commands.createEntity()` pendant `Input`
n'apparaît dans les requêtes qu'après le flush de `Input`. Un système de
`PreSimulation` peut ensuite l'observer.

## Gestion des erreurs

Tous les systèmes d'une même phase partagent le même `CommandBuffer`. Si l'un
d'eux échoue avant le flush :

- les commandes différées produites par les systèmes précédents de la phase
  sont abandonnées ;
- les réservations d'entités sont annulées ;
- les mutations passées par `stageResourceMutation()` sont annulées dans
  l'ordre inverse ;
- les phases suivantes ne sont pas exécutées ;
- l'erreur originale est propagée.

Cette protection ne constitue pas une transaction complète du `World`. Les
mutations directes réalisées par un système ne sont pas annulées. De même, si
une commande échoue au milieu du flush, les commandes déjà appliquées ne sont
pas automatiquement inversées.

### Règle transactionnelle

Un système qui met des commandes en file ne fait **aucune mutation directe
liée à ces commandes**. Tout ce qui doit réussir ou échouer avec elles passe
par le même `CommandBuffer` :

- `commands.defer(() => …)` pour une mutation appliquée au flush ;
- `commands.stageResourceMutation(apply, rollback)` pour une mutation visible
  tout de suite mais annulée si la phase échoue.

Exemple : débiter la stamina d'un joueur puis mettre en file la naissance de
ses cellules. Si le débit est une écriture directe et qu'un système suivant de
la phase échoue, les cellules ne naissent pas mais la stamina reste débitée.

## Accès déclarés

`reads` et `writes` sont un contrat vérifié, pas un commentaire.
`Testing/AccessRecorder.ts` fournit un `RecordingScheduler` : branché sur un
monde de test, il note ce que chaque système touche réellement et
`undeclaredAccesses()` liste les écarts.

- Un accès non déclaré, ou un changement structurel (ajout, retrait,
  remplacement de composant) déclaré seulement en lecture, est un écart.
- Une **façade de service** se déclare à la place de ce qu'elle touche : un
  système qui applique un effet déclare la façade des effets, pas chaque
  composant que le moteur d'attributs modifie. La liste des façades du jeu est
  dans `App/Testing/frameContract.ts`.
- Limite : lire et modifier une ressource passent tous deux par
  `resources.get`. La sonde garantit la déclaration, pas qu'une ressource
  déclarée en lecture n'est jamais modifiée.

`App/GameSimulation.integration.test.ts` applique cette vérification à chaque
scénario, et `App/FrameContract.test.ts` vérifie qu'une valeur n'a d'écrivains
que dans une seule feature, hors exceptions listées et commentées.

## Tags, exclusion et observateurs

- `defineTag(name)` déclare un composant sans donnée ; `world.addTag` et
  `commands.addTag` le posent, poser deux fois le même tag est sans effet.
- `world.query(A, B).without(T)` exclut les entités qui portent `T`.
- `world.observeRemoved(type, handler)` appelle `handler(entity, value)`
  quand un composant est retiré ou que son entité est détruite, donc au flush.
  C'est le point d'accroche du nettoyage possédé par une autre feature.

## Inspection et réinitialisation

`getExecutionOrder()` retourne uniquement les noms des systèmes dans l'ordre
compilé. Cette méthode permet d'inspecter et de tester l'ordonnancement sans
exécuter un cycle. `describe()` retourne, dans le même ordre, tout ce que
chaque système déclare (phase, priorité, dépendances, accès) et
`hasSystem(name)` dit si un nom est enregistré.

`clear()` retire tous les systèmes enregistrés et invalide l'ordre compilé. Le
`Scheduler` peut ensuite être configuré à nouveau.

## Résumé

Le `Scheduler` est la frontière entre la déclaration des systèmes et leur
exécution. Les systèmes décrivent quand et relativement à quoi ils doivent
s'exécuter ; le `Scheduler` transforme ces contraintes en un ordre stable,
exécute chaque phase et contrôle le moment où les changements structurels
deviennent visibles.
