# Plants

Ce que le client sait d'une plante : l'essence, les comportements et le cycle
de naissance de chaque cellule, les catalogues qui les décrivent, et la
pousse qui s'en déduit. Le client ne fait vivre aucune cellule : il reçoit
le résultat de chaque pas.

Le vocabulaire (essences, comportements, formes de naissance, durées de
pousse) est dans `apps/shared/content/` : cartes, essences et moteur
déclarent et lisent les comportements dans la même forme
(`apps/shared/content/behaviors.ts`), sans traduction.

Les règles du vivant (quelles cellules naissent, poussent, agissent et
meurent à chaque cycle) sont dans le moteur du serveur :
`apps/server/src/engine/plants/` et les systèmes `growth`, `evolution`,
`weatherEffects` et `lifecycle` de `apps/server/src/engine/systems/`. Elles
sont décrites dans
[`LIFECYCLE.md`](../../../server/src/engine/plants/LIFECYCLE.md) (naissance,
effets, mort) et
[`BIRTH_COMPETITION.md`](../../../server/src/engine/plants/BIRTH_COMPETITION.md)
(qui obtient une case disputée).

Dans ce document, un chemin relatif part de ce dossier ; les autres sont
donnés depuis la racine du dépôt.

## Ce que la feature possède

| État                                                | Rôle                                              | Écrivain                                                                |
| --------------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------- |
| `EssenceRefComponentType`                           | essence de la cellule                             | `net.replication-apply`, quand la cellule apparaît                      |
| `BehaviorSetComponentType`                          | comportements portés, avec leur budget d'héritage | `net.replication-apply`, quand la cellule apparaît et quand elle change |
| `LifecycleStateComponentType`                       | cycle de naissance, d'où se déduit la pousse      | `net.replication-apply`, quand la cellule apparaît                      |
| `EssenceCatalogResource`, `BehaviorCatalogResource` | définitions, immuables                            | fixées au lancement (`installPlantsState`)                              |
| `PlantsBalanceResource`                             | formes de naissance et durées de pousse           | fixées au lancement (`installPlantsState`)                              |

`net.replication-apply`
(`apps/client/code/Net/Systems/ReplicationApply.system.ts`) écrit à travers la
réplication des cellules de Map (`apps/client/code/Map/Storage/`) :
`plantCellReplicaComponents` décrit l'essence, les comportements et le cycle
de naissance d'une cellule qui apparaît, `plantCellBehaviors` les
comportements d'une cellule déjà connue. Map les pose sans les connaître.

Plants ne possède ni la vie ni la reproductibilité d'une cellule : ce sont
des attributs, répliqués par Attributes. Elle lui fournit les modificateurs
innés d'une cellule par le port `InnateModifierSourceResource`
(`Behaviors/Modifiers/InnateModifiers.ts`) : le client calcule ainsi les
mêmes valeurs courantes que le serveur, sans que ces modificateurs voyagent.

## API publique

`main.ts` :

| Export                                                                               | Usage                                                                                                   |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `installPlantsState(runtime, options)`                                               | catalogues, équilibrage, source des modificateurs innés ; requiert Attributes                           |
| `plantCellReplicaComponents`, `plantCellBehaviors`                                   | ce que Plants apporte à une cellule reçue de l'autorité                                                 |
| `createCellGrowthReader`, `effectiveReproductionPoints`                              | où en est la pousse d'une cellule : rendu et calques de debug de Map                                    |
| `createBehaviorDisplayReader`                                                        | ce que montrent les comportements portés par une cellule (icône et couleur) : rendu de Map              |
| `EssenceRefComponentType`, `BehaviorSetComponentType`, `LifecycleStateComponentType` | clés de composants, lues par Map                                                                        |
| `EssenceCatalogResource`, `BehaviorCatalogResource`, `PlantsBalanceResource`         | clés de ressources, lues par Map et Cards                                                               |
| `createBehaviorCatalog`, `createEssenceCatalog`, `toBehaviorInstance`                | réexportés de `apps/shared/content/` ; hors de Plants, servent aux tests qui montent un monde à la main |
| `PLANTS_INNATE_MODIFIER_SOURCE`                                                      | la source que pose `installPlantsState`, pour ces mêmes tests                                           |

`installPlantsState` est appelé par `apps/client/code/App/installGameState.ts`,
qui lui remet l'équilibrage et les comportements du contenu des cartes.

Plants n'a ni système ni vue : ses cellules sont dessinées par Map.

## Pousse

Rien n'est répliqué pour la pousse : elle se déduit du cycle reçu.
`createCellGrowthReader` (`Utilities/CellGrowth.ts`) lit le cycle de
naissance de la cellule, le cycle courant et la durée de pousse de sa
famille (`PlantsBalanceResource`), et les remet à `cellGrowth`
(`apps/shared/content/growth.ts`), la fonction dont se sert aussi le
moteur du serveur. Sans `PlantsBalanceResource`, toute cellule est adulte.

Tant qu'une cellule pousse, ses modificateurs innés n'agissent pas
(`behaviorsActive`).

## Comportements : définition et instance

Une définition de comportement (`BehaviorCatalogResource`) porte toute la
configuration et ne change jamais. Une cellule ne porte qu'une
`BehaviorInstance` : l'identifiant de la définition, le budget d'héritage qui
lui reste et, si le comportement progresse, sa progression (`BehaviorState`,
aujourd'hui le curseur d'une suite de naissances). Le client reçoit ces
instances dans les trames et ne les fait pas avancer ;
`Components/BehaviorSet.component.ts` refuse des identifiants en double ou
vides et un budget invalide.

Le catalogue (`apps/shared/content/catalogs/BehaviorCatalog.ts`) réunit
les comportements intégrés
(`apps/shared/content/catalogs/builtinBehaviors.ts`) et ceux que déclare
le contenu des cartes ; il valide et fige chaque définition à sa
construction.

## Changements structurels

Aucun par Plants elle-même : elle décrit les composants d'une cellule
(`Storage/plantCellComponents.ts`), Map les met en file dans le
`CommandBuffer` de la trame.

## Dépendances

Core, Attributes (le port des modificateurs innés) et le contenu partagé
(`apps/shared/content/`). Plants ne connaît ni Map, ni Cards, ni Player.
