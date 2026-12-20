# Plan de migration ECS — Player

## Objectif

Représenter chaque joueur comme une entité composée et déplacer la récupération, la dépense de stamina, la sélection et l'appartenance aux équipes dans des systèmes dédiés. Les renderers ne doivent plus recevoir un objet `Player` riche.

## Critères de maturité 5/5

- Chaque joueur possède un `EntityId` et un `PlayerId` métier stable.
- Identité, stamina et équipe sont des composants séparés.
- La sélection du joueur local est une ressource explicite.
- Les règles de stamina sont exécutées par des systèmes.
- Les systèmes ne possèdent ni roster ni renderer.
- Cards et Map utilisent des commandes ou contrats Core, pas `PlayerSystem`.
- Le rendu utilise un snapshot extrait des composants.

## Modèle cible

```text
PlayerEntity
├── PlayerIdentityComponent    { playerId, label }
├── StaminaComponent           { current, maximum }
├── TeamMembershipComponent    { teamId }
└── LocalPlayerComponent       { slot }

Resources
├── SelectedPlayerResource     { entityId }
└── PlayerConfigResource       { recoveryPerSecond }
```

## Phase 0 — Protéger les invariants actuels

- [ ] Conserver les tests de Player, PlayerRoster, Team et TeamRoster.
- [ ] Ajouter un scénario multi-joueurs couvrant sélection, récupération et dépense.
- [ ] Capturer les snapshots de stamina et d'équipe actuels.
- [ ] Tester les identifiants invalides, doublons et changements d'équipe.

## Phase 1 — Créer les entités et composants Player

- [ ] Créer une entité pour chaque configuration de joueur.
- [ ] Ajouter `PlayerIdentityComponent`.
- [ ] Ajouter `StaminaComponent` sans méthode métier.
- [ ] Ajouter `TeamMembershipComponent`.
- [ ] Ajouter `LocalPlayerComponent` si plusieurs slots locaux doivent être distingués.
- [ ] Créer `SelectedPlayerResource`.
- [ ] Remplacer les maps du roster par des requêtes et un index `PlayerId → EntityId`.

## Phase 2 — Extraire les systèmes métier

- [ ] Créer `StaminaRecoverySystem` lisant le delta temps et la configuration.
- [ ] Créer `StaminaSpendingSystem` consommant des commandes de dépense.
- [ ] Créer `PlayerSelectionSystem` validant les changements de sélection.
- [ ] Créer `TeamMembershipSystem` pour les changements d'équipe.
- [ ] Définir l'ordre entre récupération, commandes de placement et rendu.
- [ ] Émettre des événements seulement lorsque les données changent.

## Phase 3 — Remplacer les interfaces objet

- [ ] Remplacer `PlacementActor` par des commandes contenant l'entité ou le `PlayerId`.
- [ ] Fournir un service de lecture ou une query pour les données publiques du joueur.
- [ ] Remplacer `getPlayer()` et `getPlayers()` par des snapshots ou queries en lecture seule.
- [ ] Supprimer la dépendance Cards → `PlayerSystem`.
- [ ] Supprimer la dépendance Map → `TeamResolver` concret.

## Phase 4 — Migrer le rendu Player

- [ ] Créer `PlayerUiExtractionSystem` produisant les options de sélection et le snapshot de stamina.
- [ ] Faire consommer ces snapshots par `PlayerSelectorRenderer` et `StaminaRenderer`.
- [ ] Déplacer les événements DOM/Pixi dans un adaptateur input ou un système de présentation.
- [ ] Faire de l'input une commande `SelectPlayerCommand`.
- [ ] Retirer PixiJS de `PlayerSystem`, puis supprimer cette façade quand tous les consommateurs ont migré.

## Phase 5 — Nettoyer les anciennes abstractions

- [ ] Supprimer la classe riche `Player`.
- [ ] Supprimer `PlayerRosterComponent`, `TeamComponent` et `TeamRosterComponent` après migration.
- [ ] Déplacer les configurations par défaut vers `Resources` ou `Definitions`.
- [ ] Exposer `registerPlayerFeature(world)` depuis `main.ts`.
- [ ] Interdire les imports directs vers les dossiers internes Player.

## Dépendances

- Requiert `EntityId`, `World`, queries, ressources et commandes Core.
- Doit précéder la migration finale de Cards.
- Fournit Ownership et TeamMembership à Map et Plants via des composants/contrats partagés.

## Validation

- [ ] Parité des règles de stamina.
- [ ] Parité de la sélection locale et de l'affichage.
- [ ] Une dépense impossible ne modifie aucun composant.
- [ ] Une commande de placement débite exactement une fois.
- [ ] Chaque `PlayerId` correspond à une seule entité.
- [ ] Chaque joueur appartient à au plus une équipe.
- [ ] Aucun système Player ne possède de composant.

## Définition de terminé

- [ ] Les joueurs sont des entités composées.
- [ ] Stamina, sélection et équipe sont gérées par des systèmes.
- [ ] Les autres features ne dépendent plus de `PlayerSystem`.
- [ ] Les renderers consomment uniquement des snapshots.
- [ ] Les anciennes classes roster et modèle riche sont supprimées.
- [ ] Tous les tests passent sans PixiJS pour la partie simulation.
