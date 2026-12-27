# Attributes

Les attributs des cellules et des cases, côté client : les bases et les
modificateurs reçus de l'autorité, et le calcul de la valeur courante que le
rendu affiche. Le client n'applique aucun effet : son monde est une réplique.

Le vocabulaire et les calculs purs (table des attributs, agrégation, effets,
calcul des dégâts, validation) sont dans `apps/shared/content/`
(`attributes.ts`, `modifiers.ts`, `effects.ts`, `activeModifiers.ts`), lus par
le serveur comme par le client.

Tout ce qui change l'état (effets, empilement, durée et expiration des
modificateurs, libération à la mort d'une cellule, invariants de vie) est
dans le moteur du serveur : `apps/server/src/engine/attributes/` et
`apps/server/src/engine/systems/modifierExpiration.system.ts`.

Dans ce document, un chemin relatif part de ce dossier ; les autres sont
donnés depuis la racine du dépôt.

## Ce que la feature possède

| État                                                                                              | Rôle                                                       | Écrivain                                                                                                                                               |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ModifierStoreResource`                                                                           | modificateurs actifs, de case et de cellule                | `net.replication-apply`, par `restoreModifiers` (état complet) ou `applyModifierChanges` (différences)                                                 |
| `AttributeChangeLogResource`                                                                      | cellules dont un attribut vient de changer                 | les ports de réplication y notent ce qu'ils reçoivent ; `map.render-extraction` le vide (`drain()`) pour redessiner                                    |
| `InnateModifierSourceResource`                                                                    | port : d'où viennent les modificateurs innés d'une cellule | fourni au lancement par Plants (`installPlantsState`)                                                                                                  |
| bases `Vitality` et `Reproduction` (clés dans `apps/client/code/Core/Contracts/Cell.contract.ts`) | `life`, `maximumLife`, `points`                            | Map à la création de la cellule, puis `restoreCellAttributeBases` (`Utilities/AttributeWrites.ts`) ; une règle ESLint interdit toute autre affectation |

Le journal est écrit par deux features (Net le remplit, Map le vide) : c'est
une exception consignée dans `apps/tests/App/FrameContract.test.ts`
(`KNOWN_SHARED_WRITERS`).

## API publique

`main.ts` :

| Export                                                                                                                 | Usage                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `installAttributeState(world)`                                                                                         | pose le magasin et le journal ; appelé par `apps/client/code/App/installGameState.ts` |
| `createCellAttributeReader(world)`                                                                                     | seul chemin de lecture d'une valeur courante                                          |
| `ModifierStoreResource`, `AttributeChangeLogResource`, `InnateModifierSourceResource`                                  | clés déclarées par les systèmes qui lisent ou appliquent                              |
| `restoreModifiers`, `applyModifierChanges`, `restoreCellAttributeBases`                                                | port de réplication : ce qu'une trame refait du magasin et des bases                  |
| `CellAttributeReader`, `CellAttributeBases`, `ModifierChanges`, `InnateModifierSource`, `InnateModifierReader` (types) | formes de ce qui précède                                                              |

Tout le reste du dossier est privé : le lint (`life/feature-boundaries`)
refuse un import venu d'une autre feature qui ne passe pas par `main.ts`.

## Un service, pas un système

Attributes n'a aucun système. Le lecteur est appelé de façon synchrone par
les extractions de Map (`map.render-extraction`, `map.tile-info-extraction`,
`map.seed-range-extraction`, `map.debug-overlay-extraction`) ; les ports de réplication, par
`net.replication-apply` (`apps/client/code/Net/Storage/Snapshot.ts`) et par la
réplication des cellules de Map (`apps/client/code/Map/Storage/CellReplication.ts`).

Conséquence pour les déclarations d'accès : un système qui lit un attribut
déclare `ModifierStoreResource`, celui qui applique une trame déclare
`AttributeChangeLogResource` en écriture. Ces deux clés tiennent lieu de
façade pour tout ce qui est touché derrière elles (voir
`apps/tests/App/serviceCoverage.ts`).

## Valeur courante

`(base + Σ add) × (1 + Σ percent)`, bornée par la définition de l'attribut.
L'ordre des modificateurs ne change rien. Le calcul est `aggregateAttribute`
(`apps/shared/content/modifiers.ts`), la fonction dont se sert aussi le
moteur du serveur : le client affiche la valeur que l'autorité applique.

`Utilities/CellAttributes.ts` lui donne :

- la base : le composant de la cellule pour `life`, `maximumLife` et
  `reproductionPoints` ; la météo publiée (`WeatherSnapshotResource`) pour
  `degrees` et `windStrength`, 0 sans météo ; 0 pour les autres (`guard`
  et `silence` compris : une case n'est gardée ou réduite au silence que
  par ses modificateurs). La base d'un attribut de case est
  `tileAttributeBase` (`apps/shared/content/attributes.ts`), la règle dont
  se sert aussi le moteur ;
- les modificateurs actifs du magasin : ceux de la cellule (par `lifeId`)
  pour un attribut de cellule, ceux de sa case pour un attribut de case ;
- les modificateurs innés, lus par le port `InnateModifierSource`. Ils ne
  sont ni stockés ni répliqués : la feature qui les fournit décide quand ils
  agissent (Plants : pas tant que la cellule pousse).

`life` et `reproductionPoints` ne reçoivent aucun modificateur : leur valeur
courante est leur base.

## Réplication

Le client ne rejoue aucune règle : ni empilement, ni échéance, ni vie
rabotée, ni retrait à la mort d'une cellule. L'autorité envoie chaque pose
et chaque retrait de modificateur, et des bases déjà conformes à ses
invariants.

- `restoreModifiers` remplace le magasin par un état complet ;
  `applyModifierChanges` retire puis pose, rang (`id`) compris.
- `restoreCellAttributeBases` recopie `life`, `maximumLife` et
  `reproductionPoints` sans rien corriger.
- Chaque port note dans le journal les cellules dont une valeur vient de
  bouger : celle dont les bases changent, celle qui porte le modificateur, ou
  celle qui occupe sa case. Une entité notée peut avoir disparu quand le
  rendu passe : à lui de le vérifier.

Dans une trame, les modificateurs passent après les cellules : le journal ne
note que des cellules qui existent.

## Changements structurels

Aucun. Attributes n'ajoute ni ne retire de composant et ne crée aucune
entité : il écrit dans le magasin et dans des composants déjà posés.

## Dépendances

Core et le contenu partagé (`apps/shared/content/`) seulement (règle
ESLint dans `eslint.config.mjs`). Ce que les autres features savent d'une
cellule lui arrive par le port `InnateModifierSource`.

## Exception assumée : un magasin, pas des composants

Les modificateurs vivent dans `ModifierStore`
(`Resources/ModifierStore.resource.ts`), pas dans un composant par cellule.

- Un modificateur de case est adressé par ses coordonnées et survit aux
  cellules qui passent dessus : il n'a pas d'entité à qui appartenir.
- Un modificateur de cellule est adressé par `lifeId`, l'identité stable
  d'une machine à l'autre, pas par `EntityId`.
- Le magasin se sérialise tel quel (`snapshot()` / `restore()`) : c'est le
  point d'accroche de sa réplication (`Utilities/ModifierReplication.ts`).

Pour les modificateurs de cellule, c'est en tension avec la règle « pas
d'état par entité dans un sous-système »
(`docs/ECS/04-adding-a-feature-decision-tree.md` §4.9).

À revoir le jour où une requête doit filtrer les cellules par statut
(« toutes les cellules empoisonnées ») : passer alors à un composant de
statut plus un tag.

## Reporté, faute de mesure

- Index `lifeId → EntityId` : `indexCellsByLifeId`
  (`Utilities/ModifierReplication.ts`) parcourt toutes les cellules vivantes
  à chaque lot reçu qui touche un modificateur de cellule.
- Bases pilotées par table : à faire au quatrième attribut stocké.
