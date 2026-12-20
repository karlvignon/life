# Plan de migration ECS — Plants

## Objectif

Transformer Plants en ensemble de définitions immuables et de systèmes purs opérant sur les composants des cellules vivantes. La feature ne doit plus porter de logique dans `Essence` ou `TileBehavior`, ni dépendre des implémentations internes de Map.

## Critères de maturité 5/5

- Les essences et comportements sont des définitions ou ressources immuables.
- Les composants attachés aux cellules ne contiennent que des identifiants et données d'état.
- L'évolution, la compétition, l'héritage, la météo et les hooks sont des systèmes.
- Les systèmes lisent et écrivent le monde par requêtes et commandes.
- Plants ne dépend que de contrats Core pour la grille, les joueurs, équipes et météo.
- Les calculs sont déterministes et testables sans monde complet.
- L'ordre entre systèmes est déclaré dans le scheduler.

## Architecture cible

```text
Plants/
├── Definitions/
│   ├── EssenceDefinition.ts
│   ├── BehaviorDefinition.ts
│   └── catalogs/
├── Components/
│   ├── EssenceRefComponent.ts
│   ├── BehaviorSetComponent.ts
│   └── LifecycleStateComponent.ts
├── Resources/
│   ├── EssenceCatalogResource.ts
│   └── BehaviorCatalogResource.ts
├── Systems/
│   ├── EvolutionSystem.ts
│   ├── BirthCompetitionSystem.ts
│   ├── GenerationMergeSystem.ts
│   ├── BehaviorInheritanceSystem.ts
│   ├── WeatherEffectSystem.ts
│   └── LifecycleSystem.ts
└── Contracts/
```

## Phase 0 — Protéger les règles existantes

- [ ] Conserver tous les tests unitaires des essences, comportements et catalogues.
- [ ] Créer des tests de parité pour chaque famille : Static, Game of Life, HighLife, Flora, Mushroom et Tree.
- [ ] Capturer les résultats des compétitions multi-équipes.
- [ ] Capturer les résultats d'héritage, rotation, météo et hooks.
- [ ] Vérifier explicitement le déterminisme avec les mêmes entrées.

## Phase 1 — Séparer définitions, ressources et composants

- [ ] Remplacer les instances `Essence` par `EssenceDefinition` immuables indexées par `EssenceId`.
- [ ] Déplacer `EssenceCatalog` dans `Resources`.
- [ ] Déplacer `TileBehaviorFactory` et les factories dans `Definitions` ou `Factories`.
- [ ] Représenter les comportements attachés par identifiant et données sérialisables.
- [ ] Supprimer les références d'objet `Essence` et `TileBehavior` des composants Map.
- [ ] Définir la validation au chargement des catalogues, pas pendant chaque frame.

## Phase 2 — Conserver et adapter les systèmes purs existants

- [ ] Garder `computeNextGeneration` comme cœur pur de `EvolutionSystem`.
- [ ] Garder `resolveBirthCompetition` comme algorithme pur.
- [ ] Garder `mergeGenerations` comme algorithme pur.
- [ ] Adapter leurs entrées à des snapshots issus des requêtes ECS.
- [ ] Faire écrire leurs résultats via un `CommandBuffer` et des deltas de composants.
- [ ] Déclarer l'ordre `Evolution → Competition → Merge → Lifecycle`.
- [ ] Tester les fonctions pures et leur adaptateur ECS séparément.

## Phase 3 — Sortir le comportement des essences

- [ ] Remplacer `Essence.evolve()` par `EvolutionSystem` + définitions de règles.
- [ ] Remplacer `Essence.getWeatherRepercussion()` par `WeatherEffectSystem`.
- [ ] Remplacer `Essence.createTileData()` par une factory pure de données initiales.
- [ ] Garder dans les définitions uniquement couleur, priorité, coûts et paramètres.
- [ ] Vérifier qu'aucune définition n'accède au monde ou à une entité.

## Phase 4 — Sortir les hooks de `TileBehavior`

- [ ] Remplacer les méthodes `onBirth`, `onCycle` et `onDeath` par des handlers de systèmes enregistrés par type.
- [ ] Déplacer `LifecycleHookRunner` de `Components` vers `Systems`.
- [ ] Créer des événements structurés `CellBorn`, `CellCycled` et `CellDied`.
- [ ] Faire produire des commandes déclaratives par les handlers.
- [ ] Appliquer les commandes à la frontière de phase pour éviter les mutations pendant les requêtes.
- [ ] Migrer progressivement chaque comportement avec tests de parité.

## Phase 5 — Migrer l'héritage et les modificateurs

- [ ] Transformer `BehaviorInheritanceComponent` en données de configuration ou ressource.
- [ ] Créer `BehaviorInheritanceSystem` pour composer les comportements des nouveau-nés.
- [ ] Représenter les budgets d'héritage dans un composant sérialisable.
- [ ] Fournir les effets à Map sous forme de commandes Core partagées.
- [ ] Supprimer les imports Plants vers `Map/Utilities/Modifier`.

## Phase 6 — Casser les cycles inter-features

- [ ] Déplacer `CellIndex`, `GridBounds`, `PlayerId`, `TeamId` et `WeatherSnapshot` vers des contrats Core.
- [ ] Interdire Plants → Map interne.
- [ ] Interdire Map Components → Plants Systems.
- [ ] Exposer `registerPlantsFeature(world)` dans `main.ts`.
- [ ] Faire enregistrer catalogues, ressources et systèmes par cette façade.

## Dépendances

- Requiert le noyau ECS Core.
- Se migre en parallèle de Map.
- Lit les ressources Weather et les composants Ownership via des contrats Core.
- Ne doit pas importer Cards pour définir les identifiants de comportements.

## Validation

- [ ] Parité de toutes les générations existantes.
- [ ] Parité des compétitions et coûts de reproduction.
- [ ] Parité des hooks et de l'ordre de leurs effets.
- [ ] Parité des effets météo et modificateurs.
- [ ] Sérialisation complète des définitions et composants Plants.
- [ ] Aucun objet de définition ne contient une méthode de simulation.
- [ ] Aucun système Plants ne dépend de PixiJS.

## Définition de terminé

- [ ] `Essence.evolve()` et les hooks comportementaux ont disparu des composants.
- [ ] Toutes les règles sont exécutées par des systèmes enregistrés.
- [ ] Les cellules référencent les essences et comportements par identifiant.
- [ ] Les catalogues sont des ressources immuables.
- [ ] Le cycle `Map ↔ Plants` est supprimé.
- [ ] Tous les tests de parité passent.
