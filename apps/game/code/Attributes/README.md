# Attributes

Moteur Attribute + Effect + Modifier du jeu. Une règle de jeu décrit un effet
et le lui remet ; lui seul lit une valeur courante et écrit une base.

Le vocabulaire (table des attributs, agrégation, effets, calcul des dégâts,
validation) est dans `apps/shared/contracts`, sans dépendance au client : il
est écrit pour être relu tel quel par un serveur.

## Ce que la feature possède

| État                                                                             | Rôle                                                        | Écrivain                                                                                 |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `ModifierStoreResource`                                                          | modificateurs actifs, de case et de cellule                 | le moteur seul (`createEffectApplier`, expiration, nettoyage)                            |
| `AttributeChangeLogResource`                                                     | ce qui vient de changer, et les cellules vidées de leur vie | le moteur ; drainé par le rendu de Map et la règle de mort de Plants                     |
| `InnateModifierSourceResource`                                                   | port : d'où viennent les modificateurs innés d'une cellule  | la feature qui les décrit (Plants)                                                       |
| bases `Vitality` et `Reproduction` (clés dans `Core/Contracts/Cell.contract.ts`) | `life`, `maximumLife`, `points`                             | `Utilities/AttributeWrites`, interne ; une règle ESLint interdit toute autre affectation |

## API publique (`main.ts`)

| Fonction                               | Usage                                                                  |
| -------------------------------------- | ---------------------------------------------------------------------- |
| `createEffectApplier(world, commands)` | seul point d'entrée des conséquences : dégât, soin, base, modificateur |
| `createCellAttributeReader(world)`     | seul chemin de lecture d'une valeur courante                           |
| `clearAttributes(world)`               | remise à zéro, pour une carte vidée                                    |
| `installAttributeResources(world)`     | ressources et nettoyage, sans système (tests, outils)                  |
| `registerAttributesFeature(runtime)`   | le tout, avec l'expiration                                             |

Tout le reste du dossier est privé : le lint refuse un import qui ne passe
pas par `main.ts`.

## Un service, pas un système

Le moteur est appelé de façon synchrone par les systèmes des autres features.
Un effet doit répondre tout de suite : un dégât qui tue déclenche les effets
de mort de la cellule dans la même résolution, et la règle appelante a besoin
du résultat (`EffectOutcome`) pour continuer. Un événement différé ne
conviendrait pas.

Conséquence pour les déclarations d'accès : un système qui lit un attribut
déclare `ModifierStoreResource`, un système qui applique un effet déclare
`AttributeChangeLogResource` en écriture. Ces deux clés tiennent lieu de
façade pour tout ce que le moteur touche derrière elles (voir
`App/Testing/frameContract.ts`).

## Systèmes et ordre

| Système                          | Phase                         | Quand                                              |
| -------------------------------- | ----------------------------- | -------------------------------------------------- |
| `attributes.modifier-expiration` | PreSimulation, étape `Upkeep` | une fois par cycle (`runIf: simulationStepActive`) |

## Règles, comme critères d'acceptation

**Valeur courante.** `(base + Σ add) × (1 + Σ percent)`, bornée par la
définition de l'attribut. L'ordre des modificateurs ne change rien.

**Empilement.** Une source ne tient qu'un modificateur d'un nom donné (`key`)
sur une cible. Le reposer remplace le précédent et repart sur sa nouvelle
durée. Deux sources, ou deux noms, se cumulent.

**Durée.** Fixée quand le modificateur est posé :

- `cycles` : agit jusqu'à la fin du cycle `pose + duration` et tombe au début
  du suivant ; le cycle de la pose ne compte pas dans la durée ;
- `while-source-alive` (défaut) : tombe quand la cellule source disparaît ;
- `permanent` : ne tombe que par un retrait explicite ou `clearAttributes`.

Une durée se compte en cycles de simulation, jamais en temps réel : rien
n'expire entre deux pas, ni en pause.

**Retrait.** Quand une cellule disparaît (son composant `LifeIdentity` est
retiré), le moteur retire les modificateurs qu'elle portait et ceux qui
étaient liés à sa vie, où qu'ils soient posés. C'est un observateur de
retrait : la feature qui tue la cellule n'a rien à demander.

**Invariants.** `life ≤ maximumLife` courant, à tout moment. Un modificateur
de vie maximale qui tombe rabote la vie des cellules concernées, et le
changement est noté dans le journal.

**Modificateurs innés.** Ils viennent du port `InnateModifierSource` et ne
sont pas stockés : la feature qui les fournit décide quand ils agissent
(Plants : pas tant que la cellule pousse).

## Changements structurels

Aucun. Le moteur n'ajoute ni ne retire de composant et ne tue personne : il
signale une cellule vidée de sa vie (`markDepleted`), Plants décide de sa
mort. Poser un modificateur passe par `commands.defer`, donc annulé si la
phase échoue.

## Dépendances

Core seulement (règle ESLint). Ce que les autres features savent d'une
cellule lui arrive par le port `InnateModifierSource`.

## Exception assumée : un magasin, pas des composants

Les modificateurs vivent dans `ModifierStore`, pas dans un composant par
cellule.

- Un modificateur de case est adressé par ses coordonnées et survit aux
  cellules qui passent dessus : il n'a pas d'entité à qui appartenir.
- Un modificateur de cellule est adressé par `lifeId`, l'identité stable
  d'une machine à l'autre, pas par `EntityId`.
- Le magasin se sérialise tel quel (`snapshot()` / `restore()`), ce qui est
  le point d'accroche de sa réplication.

Pour les modificateurs de cellule, c'est en tension avec la règle « pas
d'état par entité dans un sous-système » (`docs/ECS/04` §4.9). L'écrivain
unique est tenu par le lint, pas par le stockage.

À revoir le jour où une requête doit filtrer les cellules par statut
(« toutes les cellules empoisonnées ») : passer alors à un composant de
statut plus un tag.

## Reporté, faute de mesure

- Index `lifeId → EntityId` : `settleCellsAfterRemoval` parcourt toutes les
  cellules vivantes pour retrouver celles qu'un retrait touche.
- Bases pilotées par table : à faire au quatrième attribut stocké.
