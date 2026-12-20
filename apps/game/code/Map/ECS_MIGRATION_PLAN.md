# Plan de migration ECS — Map

## Objectif

Remplacer le `MapComponent` monolithique par une représentation sparse où chaque cellule vivante est une entité composée. La grille, les index spatiaux et les buffers de changements restent des ressources du monde.

## Critères de maturité 5/5

- Une incarnation vivante correspond à une entité, identifiée indépendamment de sa position.
- Une case vide n'est pas une entité.
- Position, essence, propriétaire, vitalité, reproduction, rotation et comportements sont séparés.
- Les règles de placement, cycle de vie, modificateurs et rendu sont des systèmes.
- Aucun composant Map n'importe Plants, Player, Weather ou un système concret.
- Les interactions passent par des contrats Core, des ressources ou des commandes.
- Le rendu est alimenté par une extraction immutable ou un flux de deltas.
- Les performances restent au moins équivalentes au benchmark actuel.

## Modèle cible

```text
LivingCellEntity
├── GridPositionComponent       { x, y }
├── EssenceRefComponent         { essenceId }
├── VitalityComponent           { life, maximumLife }
├── ReproductionComponent       { points }
├── OwnershipComponent          { playerId, teamId }
├── RotationComponent           { degrees }
├── BehaviorSetComponent        { behaviorIds }
└── LifeIdentityComponent       { lifeId }

Resources
├── GridResource               { width, height }
├── SpatialIndexResource       CellIndex -> EntityId
├── ModifierIndexResource
├── MapRevisionResource
└── MapChangeBufferResource
```

## Phase 0 — Caractériser la carte existante

- [x] Conserver les tests et benchmarks de `MapComponent`.
- [ ] Ajouter des snapshots de référence pour placement, naissance, mort, resize et clear.
- [ ] Ajouter des scénarios de référence pour hooks et modificateurs.
- [ ] Mesurer mémoire, temps de génération et volume des deltas de rendu.
- [ ] Documenter les invariants entre grille, `LivingCellRegistry`, tuiles et modificateurs.

## Phase 1 — Introduire les ressources et composants Map

- [x] Ajouter les composants de données listés dans le modèle cible.
- [x] Déplacer les identifiants partagés (`PlayerId`, `TeamId`, `EssenceId`) vers des contrats Core.
- [x] Créer `GridResource` et `SpatialIndexResource`.
- [x] Garantir l'unicité d'une entité vivante par index de grille.
- [x] Utiliser le `lifeId` actuel comme donnée de migration, puis définir son lien avec `EntityId`.
- [x] Créer des fonctions de conversion entre `TileSnapshot` et composants.
- [x] Tester chaque composant et chaque invariant d'index indépendamment.

## Phase 2 — Extraire les mutations structurelles

- [x] Créer `SpawnCellSystem` et `DespawnCellSystem` utilisant le `CommandBuffer`.
- [x] Créer `PlacementValidationSystem` sans dépendance vers Cards.
- [x] Créer `PlacementSystem` consommant des commandes déclaratives.
- [x] Créer `ClearMapSystem` et `ResizeGridSystem`.
- [x] Faire produire un `MapChangeBufferResource` par toutes les mutations.
- [x] Maintenir temporairement `MapSystem` comme façade vers ces commandes.
- [ ] Vérifier la parité avec `setCellAlive`, `seedCells`, `clearLivingCells` et `resize`.

## Phase 3 — Extraire la simulation du composant monolithique

- [ ] Déplacer l'expiration des modificateurs vers `ModifierExpirationSystem`.
- [ ] Déplacer les hooks vers les systèmes Plants dédiés.
- [ ] Déplacer les coûts et variations de propriétés vers des systèmes spécialisés.
- [ ] Faire de `MapStepSystem` un ordonnanceur léger, ou le supprimer au profit des phases Core.
- [x] Interdire définitivement `Map/Components → Plants/Systems`.
- [ ] Réduire `MapComponent` à un adaptateur de compatibilité, puis le supprimer.

## Phase 4 — Rendre l'accès spatial data-oriented

- [x] Remplacer les tableaux de `Tile` par l'index `CellIndex → EntityId`.
- [x] Fournir des itérations par cellules vivantes, équipe, essence et zone.
- [x] Éviter toute allocation complète de la grille pendant une génération.
- [x] Mettre à jour l'index uniquement via les commandes structurelles.
- [x] Tester les conflits de position et les suppressions différées.
- [ ] Benchmark : comparer sparse ECS et implémentation actuelle.

## Phase 5 — Migrer input et rendu

- [x] Transformer `MapInputSystem` pour produire des commandes et événements, sans modifier la carte.
- [ ] Conserver Pixi uniquement dans la couche Rendering.
- [ ] Transformer `MapRenderSystem` en extraction depuis les composants et ressources.
- [x] Conserver le mécanisme de deltas et de révisions existant.
- [ ] Remplacer `TileInfoRenderer` par un snapshot issu de `TileInfoExtractionSystem`.
- [ ] Migrer les overlays debug vers des ressources de debug et systèmes de rendu.
- [x] Retirer les accès publics `getModel()` et `getMapView()`.

## Phase 6 — Nettoyer les classifications

- [ ] Déplacer `LivingCellRegistry` vers `Storage` ou le remplacer par `SpatialIndexResource`.
- [ ] Déplacer `ModifierRegistry` vers `Storage`.
- [ ] Classer les patterns comme définitions/ressources, pas comme composants d'entité.
- [ ] Classer `Placeable` comme commande ou valeur immutable.
- [ ] Réduire `main.ts` à l'enregistrement de la feature et aux contrats publics.

## Dépendances

- Requiert le noyau ECS Core et son `CommandBuffer`.
- Doit évoluer avec Plants pour supprimer le cycle `Map ↔ Plants`.
- Consomme les contrats Player et Weather, sans importer leurs implémentations.
- Fournit à Cards une commande de placement, pas un `MapSystem` concret.

## Validation

- [ ] Parité exacte des snapshots pour tous les scénarios existants.
- [ ] Parité des règles de placement, propriété, équipe et portée de semis.
- [ ] Parité des hooks, rotations, héritages et modificateurs.
- [x] Aucun doublon dans l'index spatial.
- [x] Aucune entité pour une case vide.
- [x] Aucun composant Map ne dépend d'un système.
- [ ] Temps de génération et mémoire sans régression significative.

## Définition de terminé

- [ ] `MapComponent` et `Tile` riches sont supprimés.
- [x] Toutes les cellules vivantes sont composées dans le monde ECS.
- [ ] La simulation, l'input et le rendu sont des systèmes distincts.
- [x] La grille et les index sont des ressources explicites.
- [ ] Map ne connaît que les contrats publics des autres features.
- [ ] Tous les tests et benchmarks passent.
