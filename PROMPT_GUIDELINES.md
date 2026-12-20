# Guidelines de prompts — architecture du jeu

Ce document définit les règles à appliquer lorsqu’un prompt demande de créer,
modifier, déplacer ou refactorer du code dans `code/`.

L’objectif est de conserver une architecture organisée par domaine métier,
avec une séparation stricte entre types, logique, orchestration et interface.

## 1. Arborescence de référence

```text
code/
├── game.ts                         # Point d’entrée global
├── Core/                            # Infrastructure commune du jeu
│   ├── Types/
│   ├── Infrastructure/
│   │   └── EventBus.ts
│   ├── Controller/
│   │   ├── GameCycle.controller.ts
│   │   └── Game.controller.ts
│   └── Model/
│       ├── Game.model.ts
│       └── GameCycle.model.ts
├── Map/                             # Domaine de la carte
│   ├── Types/
│   ├── Scripts/
│   │   └── Modifier.ts
│   ├── Controller/
│   │   ├── Map.controller.ts
│   │   ├── MapInput.controller.ts
│   │   ├── MapRender.controller.ts
│   │   └── MapDebug.controller.ts
│   ├── Model/
│   │   └── Map.model.ts
│   ├── ViewModel/
│   └── View/
│       └── TileInfo.view.ts
├── Plants/                          # Domaine des plantes
│   ├── Types/
│   ├── Scripts/
│   │   └── Essences/
│   └── Model/
│       ├── Flora/
│       ├── GameOfLife/
│       ├── HighLife/
│       ├── Mushroom/
│       ├── Static/
│       └── Tree/
├── Weather/                         # Domaine météo
├── Player/                          # Domaine joueur
│   ├── Types/
│   ├── Ui/
│   ├── Controller/
│   └── Model/
├── Cards/                           # Domaine cartes
│   ├── Types/
│   ├── Model/
│   ├── Ui/
│   ├── Infrastructure/
│   ├── UseCase/
│   └── Controller/
└── Season/                          # Domaine saisons
    ├── Ui/
    ├── Model/
    └── Controller/
```

Les dossiers `Map`, `Plants`, `Weather`, `Player`, `Cards` et `Season` sont
des features métier autonomes. `Core` contient uniquement les mécanismes
transversaux nécessaires à plusieurs features.

## 2. Règles de placement

Avant d’écrire du code, identifier le domaine métier et la responsabilité de la
nouvelle pièce de code.

| Responsabilité                                         | Emplacement                                           | Exemples                         |
| ------------------------------------------------------ | ----------------------------------------------------- | -------------------------------- |
| Contrats, interfaces, enums, alias                     | `<Feature>/Types/` ou `Core/Types/`                   | `Tile.type.ts`, `Season.ts`      |
| État et règles métier                                  | `<Feature>/Model/`                                    | `Map.model.ts`, `Game.model.ts`  |
| Orchestration et coordination                          | `<Feature>/Controller/`                               | `Map.controller.ts`              |
| Cas d’usage impliquant plusieurs domaines              | `<Feature>/UseCase/`                                  | `PlaceCard.usecase.ts`           |
| État exclusivement destiné à la présentation           | `<Feature>/ViewModel/`                                | `ChunkRenderDebug.viewmodel.ts`  |
| Adaptateurs et mécanismes techniques                   | `<Feature>/Infrastructure/` ou `Core/Infrastructure/` | `EventBus.ts`, événements locaux |
| Affichage utilisateur                                  | `<Feature>/Ui/`                                       | panneaux, HUD, menus             |
| Affichage spécifique à la carte                        | `<Feature>/View/`                                     | `TileInfo.view.ts`               |
| Transformations ou opérations réutilisables du domaine | `<Feature>/Scripts/`                                  | `Modifier.ts`                    |
| Variantes métier spécialisées                          | `<Feature>/Model/<Variant>/`                          | `Plants/Model/Tree/`             |
| Initialisation globale                                 | `code/game.ts`                                        | création et démarrage du jeu     |

Ne pas créer de dossier technique global comme `models/`, `views/` ou
`utils/` si la responsabilité appartient clairement à une feature.

Un dossier de feature peut omettre les sous-dossiers dont elle n’a pas besoin.
Il ne faut pas créer de fichiers vides uniquement pour reproduire
l’arborescence.

## 3. Règles du Model

Le Model est la source de vérité de l’état et des règles du domaine.

- Il ne contient ni rendu, ni composant d’interface, ni logique d’entrée.
- Il ne dépend pas d’un Controller ou d’une View/Ui.
- Il ne modifie pas directement le DOM, les sprites ou les composants visuels.
- Il valide les mutations et protège ses invariants.
- Il expose des données via des méthodes ou des snapshots contrôlés.
- Il doit pouvoir être testé sans initialiser le jeu complet.
- Les constantes d’équilibrage et règles calculatoires doivent rester dans le
  domaine concerné, et non dans `game.ts`.
- Une variante de règle substantiellement différente doit avoir son propre
  sous-dossier dans `Model/` plutôt que multiplier les conditions dans un seul
  modèle.

Exemples :

- `Plants/Model/GameOfLife/` contient les règles de reproduction Game of Life.
- `Plants/Model/HighLife/` contient les règles propres à HighLife.
- `Plants/Model/Flora/cell.model.ts` contient l’état d’une cellule de flore.
- `Map/Model/Map.model.ts` contient la grille, ses dimensions et ses règles de
  validité.

Un Model ne doit pas importer un Controller, une Ui ou une View. Si un Model
doit signaler un changement, utiliser un retour de méthode, un événement
domaine ou une interface abstraite, sans connaître l’implémentation visuelle.

## 4. Règles des Controllers

Le Controller orchestre un domaine : il reçoit les entrées, appelle les
Models et UseCases, coordonne les services et déclenche les mises à jour
visuelles. Il ne doit pas servir de façade d'exports : utiliser `main.ts`.

- Il peut connaître le Model et la Ui/View de sa propre feature.
- Il ne doit pas devenir une seconde source d’état métier.
- Il ne doit pas contenir les règles qui appartiennent au Model.
- Il ne doit pas rendre directement l’interface si un composant `Ui` ou `View`
  peut porter cette responsabilité.
- Les événements d’une feature vont dans un Controller dédié en cas de besoin,
  par exemple `MapEvent.controller.ts`.
- La boucle de jeu et sa temporalité sont centralisées dans
  `Core/Controller/GameCycle.controller.ts`.
- La coordination générale du jeu est portée par
  `Core/Controller/Game.controller.ts`.

Les Controllers communiquent entre features via `Core/Infrastructure/EventBus.ts` ou
des contrats partagés dans `Core/Types/`. Éviter les imports directs entre
Controllers de features, sauf si le contrat d’intégration l’exige clairement.

## 5. Règles de Core

`Core` est réservé à ce qui est réellement transversal.

- `Core/Types/` contient les contrats communs et stables.
- `Game.model.ts` contient l’état global minimal du jeu, pas l’état détaillé
  de chaque feature.
- `GameCycle.controller.ts` gère le cycle update/rendu ou les phases de jeu.
- `Core/Infrastructure/EventBus.ts` gère la publication et l’écoute d’événements.
- `Game.controller.ts` assemble les features et leurs dépendances.
- Une logique spécifique à la carte, aux plantes, au joueur, aux cartes ou aux
  saisons ne doit pas être déplacée dans `Core` pour des raisons de commodité.

`game.ts` est un bootstrap. Il configure et démarre le jeu ; il ne doit pas
devenir un God Object contenant les règles de tous les domaines.

## 6. Règles de communication

Le sens de dépendance recommandé est :

```text
game.ts
  ↓
Core Controllers / UseCases
  ↓
Feature Controllers
  ↓
Models et Ui/Views
```

Les Models restent indépendants de l’affichage. Les types peuvent être
partagés lorsqu’ils décrivent un contrat, mais ne doivent pas servir de
conteneur global mutable.

Pour un événement ponctuel, préférer un événement nommé et documenté :

```ts
eventBus.emit("season:changed", { season: nextSeason });
```

Le payload doit être typé et suffisamment petit. Un événement ne doit pas
exposer directement une instance mutable interne du Model.

## 7. Nommage et conventions

- Les dossiers de domaines et catégories utilisent le PascalCase : `Plants`,
  `Controller`, `Model`, `GameOfLife`.
- Les Controllers suivent `Nom.controller.ts`.
- Les Models suivent `nom.model.ts` selon la convention illustrée par
  `Map.model.ts` et `cell.model.ts`.
- Les UseCases suivent `Nom.usecase.ts`.
- Les ViewModels suivent `Nom.viewmodel.ts`.
- Les Views suivent `Nom.view.ts`.
- Les fichiers Ui suivent une convention stable à préciser selon le composant ;
  conserver `Ui/` pour les éléments d’interface utilisateur.
- Les fichiers de types doivent avoir un nom métier explicite ; éviter
  `common.ts`, `data.ts` ou `misc.ts`.
- Corriger les fautes de nommage lors d’un nouveau fichier, mais ne pas renommer
  silencieusement un fichier existant si cela casse des imports.

## 8. Procédure obligatoire pour un prompt de modification

Pour chaque demande, l’agent doit :

1. Identifier la feature concernée et la couche concernée.
2. Vérifier si un fichier ou dossier existant couvre déjà le besoin.
3. Décrire brièvement l’état métier, les entrées, les sorties et les invariants.
4. Modifier d’abord les Types si un nouveau contrat est nécessaire.
5. Implémenter les règles dans le Model.
6. Ajouter ou adapter le Controller pour l’orchestration.
7. Ajouter la Ui/View uniquement pour refléter l’état exposé.
8. Intégrer la feature dans `Game.controller.ts` ou `game.ts` uniquement si
   nécessaire.
9. Vérifier les imports, les tests et la séparation Model/Controller/Ui.
10. Signaler explicitement toute hypothèse ou dérogation à l’arborescence.

## 9. Prompt minimal recommandé

Les prompts de développement devraient préciser :

```text
Feature concernée : <Map | Plants | Weather | Player | Cards | Season | Core>
Objectif : <comportement attendu>
Entrées : <input, événement ou données>
État métier : <données à conserver>
Règles/invariants : <contraintes>
Sorties : <état retourné, événement ou affichage>
Fichiers autorisés : <fichiers ou dossier ciblés>
Hors périmètre : <ce qui ne doit pas être modifié>
Validation attendue : <tests, compilation ou scénario>
```

Si le prompt ne précise pas la couche, l’agent doit la déduire de la
responsabilité et l’indiquer avant la modification. Si plusieurs features sont
concernées, définir le contrat d’échange avant d’ajouter des imports croisés.

## 10. Checklist de validation

- [ ] Le code est placé dans la feature métier appropriée.
- [ ] Les Types ne contiennent pas de logique d’exécution.
- [ ] Le Model contient l’état et les règles, sans dépendance visuelle.
- [ ] Le Controller orchestre sans dupliquer les règles métier.
- [ ] Aucun Model n'importe un Controller.
- [ ] Les transactions inter-features sont isolées dans un UseCase.
- [ ] L'état exclusivement visuel est placé dans un ViewModel.
- [ ] La Ui/View ne devient pas une source de vérité.
- [ ] Les échanges inter-features utilisent un contrat ou l’EventBus.
- [ ] `Core` ne contient pas de logique spécifique à une feature.
- [ ] `game.ts` reste limité au démarrage et à la configuration.
- [ ] Les nouveaux fichiers respectent le suffixe et la casse attendus.
- [ ] La compilation et les tests pertinents passent.
