# Plan de migration ECS — Weather

## Objectif

Modéliser la météo comme une ressource globale calculée par des systèmes déterministes. Séparer la simulation saisonnière, les overrides debug et la publication des changements.

## Critères de maturité 5/5

- Configuration, état simulé et override sont des ressources distinctes.
- Les systèmes Weather sont sans état interne.
- Le calcul lit la saison et l'horloge dans le monde.
- L'override ne modifie pas la valeur saisonnière mémorisée.
- Map et Plants lisent un contrat Weather partagé, sans importer l'implémentation.
- Les changements sont publiés de manière déterministe.
- Toutes les fonctions numériques sont testables isolément.

## Modèle cible

```text
Resources
├── WeatherConfigResource
├── SeasonalWeatherResource    { windStrength, degrees }
├── WeatherOverrideResource    { enabled, windStrength, degrees }
└── WeatherStateResource       { cycle, season, windStrength, degrees }

Systems
├── SeasonalWeatherSystem
├── WeatherOverrideSystem
└── WeatherPublishSystem
```

## Phase 0 — Protéger les calculs actuels

- [ ] Conserver les tests de Weather.
- [ ] Ajouter des valeurs de référence pour `smoothVariation` et `variationTarget`.
- [ ] Ajouter des transitions saisonnières à 0 %, 50 % et 100 %.
- [ ] Ajouter activation, modification et désactivation d'override.
- [ ] Vérifier que la météo saisonnière continue d'évoluer pendant un override.
- [ ] Capturer les snapshots publiés pour plusieurs cycles.

## Phase 1 — Extraire les fonctions pures

- [ ] Déplacer interpolation, sampling et variation dans des fonctions pures exportées.
- [ ] Injecter explicitement tous les seeds et intervalles via `WeatherConfigResource`.
- [ ] Supprimer les constantes cachées de la logique de frame.
- [ ] Tester les fonctions sans instancier de composant ou système.

## Phase 2 — Créer les ressources Weather

- [ ] Créer `SeasonalWeatherResource`.
- [ ] Créer `WeatherOverrideResource`.
- [ ] Créer `WeatherStateResource` comme valeur effective publiée.
- [ ] Déplacer `WeatherSnapshot` vers un contrat Core partagé.
- [ ] Garantir que les ressources contiennent uniquement des données.
- [ ] Définir les règles de validation au moment de l'écriture.

## Phase 3 — Créer les systèmes

- [ ] Faire lire `SeasonStateResource` et `GameClockResource` par `SeasonalWeatherSystem`.
- [ ] Calculer et écrire la météo saisonnière.
- [ ] Faire consommer les commandes debug par `WeatherOverrideSystem`.
- [ ] Composer la météo effective dans `WeatherPublishSystem`.
- [ ] Émettre `WeatherChanged` seulement si le snapshot effectif change.
- [ ] Déclarer l'ordre `Season → SeasonalWeather → Override → Publish → Plants/Map`.

## Phase 4 — Migrer les consommateurs

- [ ] Faire lire `WeatherStateResource` par Plants.
- [ ] Faire lire `WeatherStateResource` par Map.
- [ ] Faire lire le snapshot par l'UI via un système d'extraction.
- [ ] Remplacer les imports directs vers `WeatherContract.type.ts` par le contrat Core.
- [ ] Supprimer les callbacks EventBus de simulation après migration.

## Phase 5 — Retirer l'ancien modèle

- [ ] Faire déléguer temporairement `WeatherSystem` aux ressources ECS.
- [ ] Supprimer l'état interne de `WeatherComponent`.
- [ ] Supprimer `WeatherComponent` et `WeatherSystem` après migration des consommateurs.
- [ ] Exposer `registerWeatherFeature(world)`.
- [ ] Conserver un adaptateur EventBus uniquement si l'UI non migrée le requiert encore.

## Dépendances

- Requiert les ressources et le scheduler Core.
- Requiert la migration Season.
- Doit être disponible avant les systèmes Plants et Map utilisant la météo.

## Validation

- [ ] Parité numérique des snapshots existants.
- [ ] Déterminisme sur plusieurs milliers de cycles.
- [ ] Aucun saut de météo saisonnière après désactivation d'un override.
- [ ] Aucun événement Weather dupliqué sans changement effectif.
- [ ] Map et Plants ne dépendent plus de l'implémentation Weather.
- [ ] Les systèmes Weather ne possèdent aucun état métier.

## Définition de terminé

- [ ] Toute la météo effective réside dans les ressources du monde.
- [ ] Simulation, override et publication sont séparés.
- [ ] Weather ne dépend pas de PixiJS ou du DOM.
- [ ] Les anciennes classes `WeatherComponent` et `WeatherSystem` sont supprimées.
- [ ] Tous les consommateurs utilisent le contrat Core partagé.
- [ ] Tous les tests de déterminisme et parité passent.
