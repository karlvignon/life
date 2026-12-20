# Plan de migration ECS — Core

## Objectif

Faire de `Core` un noyau ECS générique, déterministe et indépendant de PixiJS. À la fin de la migration, `GameWorld` ne possédera plus directement les modèles et vues des features : il enregistrera des ressources, des magasins de composants et des systèmes ordonnancés.

## Critères de maturité 5/5

- Une entité est représentée par un `EntityId` opaque et stable.
- Les composants sont des données sans dépendance vers PixiJS, le DOM ou un système.
- Le monde possède les entités, les composants et les ressources.
- Les systèmes déclarent leurs lectures, écritures et phase d'exécution.
- Les systèmes travaillent par requêtes et ne possèdent pas les composants traités.
- Les créations et suppressions pendant une itération passent par un `CommandBuffer`.
- L'ordre d'exécution est explicite, déterministe et testable.
- Le rendu reçoit des données extraites du monde sans modifier la simulation.
- Le cycle de vie complet peut être testé sans navigateur.

## Architecture cible

```text
Core/
├── ECS/
│   ├── EntityId.ts
│   ├── EntityManager.ts
│   ├── ComponentType.ts
│   ├── ComponentStore.ts
│   ├── Query.ts
│   ├── ResourceStore.ts
│   ├── CommandBuffer.ts
│   ├── System.ts
│   ├── Scheduler.ts
│   └── World.ts
├── Events/
│   ├── DomainEventQueue.ts
│   └── GameEvents.ts
├── Runtime/
│   ├── GameRuntime.ts
│   └── RuntimeResources.ts
├── Rendering/
│   └── RenderContext.ts
└── Types/
```

## Phase 0 — Sécuriser le comportement actuel

- [x] Conserver les 299 tests existants comme baseline.
- [x] Ajouter un test d'intégration couvrant un cycle complet : input, simulation, saison, météo, carte et rendu extrait.
- [x] Capturer l'ordre actuel des appels `update`, `step` et `render`.
- [x] Mesurer le temps d'une génération sur une petite, moyenne et grande carte.
- [x] Interdire toute dépendance `Core/ECS → PixiJS` avec ESLint.

## Phase 1 — Construire le noyau ECS minimal

- [x] Introduire un `EntityId` nominal, non réutilisé tant qu'une commande différée le référence.
- [x] Implémenter `EntityManager` avec création, existence et destruction.
- [x] Implémenter un `ComponentStore<T>` sparse et itérable.
- [x] Enregistrer les types de composants sans utiliser les noms de classes à l'exécution.
- [x] Implémenter les requêtes d'intersection sur plusieurs composants.
- [x] Implémenter `ResourceStore` pour les états uniques comme l'horloge, la saison et la météo.
- [x] Tester l'ajout, le remplacement et le retrait de composants.
- [x] Tester la destruction d'une entité et le nettoyage de tous ses composants.

## Phase 2 — Ordonnancer les systèmes

- [x] Définir les phases `Input`, `PreSimulation`, `Simulation`, `PostSimulation`, `RenderExtraction` et `Render`.
- [x] Définir le contrat `System` avec `name`, `phase`, dépendances et méthode d'exécution.
- [x] Implémenter un `Scheduler` détectant les cycles de dépendances.
- [x] Garantir un ordre stable pour deux systèmes de même priorité.
- [x] Ajouter un `CommandBuffer` appliqué entre deux phases.
- [x] Empêcher la mutation structurelle directe pendant une requête.
- [x] Tester les ordres, les erreurs de configuration et les commandes différées.

## Phase 3 — Transformer l'horloge et les événements

- [x] Remplacer le singleton `gameCycle` par une `GameClockResource` détenue par le monde.
- [x] Transformer `GameCycleSystem` en système lisant `DeltaTimeResource` et écrivant `GameClockResource`.
- [x] Remplacer les callbacks de cycle par une file d'événements ou une phase de simulation explicite.
- [x] Conserver `EventBus` comme adaptateur temporaire pour les anciennes features.
- [x] Introduire une `DomainEventQueue` vidée à des points déterministes.
- [x] Séparer les événements de simulation des événements UI et debug.

## Phase 4 — Remplacer `GameWorld` par un runtime ECS

- [x] Faire de `GameWorld` une façade temporaire autour de `World` et `Scheduler`.
- [x] Enregistrer les systèmes des features via leurs façades, sans champs spécialisés par feature.
- [x] Placer `Application`, la taille d'écran et les racines Pixi dans des ressources de runtime dédiées.
- [x] Exécuter la simulation sans Pixi dans les tests.
- [x] Faire exécuter le rendu uniquement après `RenderExtraction`.
- [x] Centraliser `destroy()` dans le runtime et vérifier la libération de chaque abonnement.
- [x] Retirer les propriétés historiques suffixées `Controller` dans `GameWorld`.

## Phase 5 — Verrouiller les frontières

- [x] Interdire `Components → Systems`.
- [x] Interdire `Components → Rendering` et `Components → Infrastructure`.
- [ ] Interdire les imports directs entre dossiers internes de features.
- [x] Déplacer les contrats inter-features stables dans `Core/Contracts`.
- [ ] Exposer chaque feature via une fonction d'enregistrement, par exemple `registerMapFeature(world)`.
- [x] Ajouter une vérification automatique des cycles d'import.

## Stratégie de compatibilité

- Garder les façades actuelles pendant la migration.
- Faire déléguer progressivement chaque façade au monde ECS.
- Ne supprimer une ancienne classe qu'après migration de tous ses consommateurs.
- Comparer les snapshots avant/après à chaque étape.

## Validation

- [x] Tous les tests existants passent.
- [x] Les tests du noyau passent sans DOM ni PixiJS.
- [x] Deux exécutions avec les mêmes entrées produisent les mêmes événements et snapshots.
- [x] Une entité détruite n'apparaît plus dans aucune requête.
- [x] Le scheduler refuse un cycle de dépendances.
- [x] Le build, le lint et les tests de fuite d'abonnements passent.

## Définition de terminé

- [x] `GameWorld` ne possède plus directement les composants des features.
- [x] Toutes les features sont enregistrées auprès du même `World`.
- [x] Aucun composant n'importe un système.
- [x] Les ressources globales sont explicites et documentées.
- [x] L'ordre complet d'une frame est défini par le scheduler.
- [x] La simulation complète fonctionne sans initialiser PixiJS.
