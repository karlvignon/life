# Compétition de naissance

Ce document décrit comment le moteur résout plusieurs propositions de
naissance visant la même case. La règle est une fonction pure,
`resolveBirthCompetition` (`evolution/competition.ts`), appelée par
`evolutionSystem` (`../systems/evolution.system.ts`) : elle ne dépend ni de
l'état de la partie, ni de l'affichage, ni de l'interface joueur. Un client
ne l'exécute jamais : il reçoit les naissances dans l'état de la partie.

Le déroulement complet d'un cycle est dans [`LIFECYCLE.md`](./LIFECYCLE.md).
Dans ce document, un chemin relatif part de ce dossier
(`apps/server/src/engine/plants/`) ; les autres sont donnés depuis la racine
du dépôt.

La compétition concerne les naissances d'évolution. La pose d'un joueur ne
remplace ni ne reprend jamais une cellule vivante : un motif qui en recouvre ne
pose que ses cases vides. Un motif qui sort de la grille, ou dont aucune case
n'est vide, est refusé en entier (`CELL_OUT_OF_BOUNDS`, `CELL_OCCUPIED`), avant
toute dépense de stamina.

## Identités utilisées

Chaque cellule vivante porte une essence (`essenceId`) et un propriétaire
(`playerId` et `teamId`). L'instantané pris par `evolutionSystem` au début de
l'évolution recopie les deux.

Une essence (`EssenceDefinition`) expose également :

- `familyId` : groupe d'essences compatibles pour l'évolution ;
- `priority` : ordre des essences dans une même famille, la plus petite
  valeur étant évaluée en premier ; à égalité, l'ordre du catalogue ;
- `evolutionBehaviorIds` : comportements d'évolution, ordonnés du plus
  prioritaire au moins prioritaire.

Par défaut, `familyId` est égal à l'identifiant de l'essence et `priority`
vaut `0`. Les essences `mushroom` et `turning-mushroom` utilisent toutes
deux la famille `mushroom`, avec Mushroom (priorité `0`) avant Turning
mushroom (priorité `1`).

Les comportements ne connaissent ni les joueurs, ni les équipes, ni leur
priorité. Ils reçoivent un instantané de cellules compatibles et retournent
leurs propositions avec les indices des parents réellement utilisés.

## Pipeline d'un pas

1. `computeEvolutionGenerations` regroupe les cellules par `familyId` +
   `teamId`.
2. Les cellules de plusieurs joueurs alliés peuvent donc compléter ensemble un
   même motif.
3. Chaque essence présente dans le groupe évalue ses comportements sur le même
   instantané familial.
4. Les propositions restent séparées et conservent leur ordre déclaratif.
5. `resolveBirthCompetition` regroupe les propositions par case cible.
6. Une proposition payable est sélectionnée pour chaque équipe.
7. Les propositions sélectionnées entrent en compétition entre équipes.
8. Le joueur propriétaire est choisi parmi les parents de l'équipe gagnante.
9. Seuls les parents de la proposition gagnante paient.
10. `inheritBehaviorSet` : le parent ayant payé le plus transmet ses
    comportements héritables ; en cas d'égalité, le parent est départagé de
    façon reproductible.
11. `mergeGenerations` donne les cases occupées après le pas ;
    `evolutionSystem` applique à la carte les survivants et les naissances
    acceptées.

Toutes les cases cibles sont traitées par index croissant. Ce choix rend la
consommation de reproductibilité déterministe quand un même parent participe à
plusieurs naissances pendant le pas.

Une cellule qui pousse encore entre dans l'instantané avec une
reproductibilité de 0 : elle peut compléter un motif, mais ne peut payer
aucun coût non nul.

Une proposition n'a pas à venir d'un motif, ni ses parents à toucher la case
visée : la tête d'un Sprout 2 propose seule la prochaine case de sa course,
qui peut être plus loin quand elle traverse des cellules de son essence
(voir « Course vers un waypoint » dans [`LIFECYCLE.md`](./LIFECYCLE.md)).
Elle entre en compétition comme les autres : un seul parent, qui paie s'il
gagne. Ce qu'une règle donne en plus au nouveau-né
(`EvolutionBirth.behaviorState`) suit la proposition gagnante, et elle
seule.

## Priorité au sein d'une équipe

Pour une équipe donnée, les propositions sont essayées dans cet ordre :

1. `priority` de l'essence ;
2. ordre du comportement dans `evolutionBehaviorIds` ;
3. ordre stable des naissances retournées par le comportement.

Une cellule n'a pas de sens : la forme de naissance d'une famille vaut dans
tous ceux de la grille (`distinctTurns`, `evolution/generations.ts`). En cases
hexagonales, un Mushroom naît donc dans un triangle, à l'endroit comme à
l'envers ; une case dont les six voisines sont de la famille en porte
deux, soit deux propositions, dont la première payable est retenue.

Un Tree ne suit aucune forme : chaque arbre fait ses rejetons seul
(`evolution.sapling`, voir `LIFECYCLE.md`). Un rejeton est une proposition
comme une autre, avec l'arbre pour seul parent.

Une floraison (`evolution.bloom`) se joue en deux tours. Sa case du milieu
passe par la compétition décrite ici. Ses rejetons, eux, ne sont posés
qu'ensuite (`resolveOffshoots`, `evolution/offshoots.ts`) : une floraison
perdue n'en donne aucun, et un rejeton ne prend jamais une case déjà gagnée.
Entre deux floraisons, l'ordre est tiré à chaque cycle.

La première proposition dont tous les parents peuvent payer le coût de
reproduction de l'essence (`reproductionCost`) est retenue. Une proposition
prioritaire non payable n'empêche donc pas une proposition suivante de
réussir. Les listes de parents ne sont jamais fusionnées entre propositions.

## Compétition entre équipes

Chaque équipe arrive avec au maximum une proposition payable pour la case.
Elles sont comparées dans l'ordre suivant :

1. nombre de parents uniques ;
2. somme de la reproductibilité restante de ces parents.

L'équipe ayant le score lexicographiquement le plus élevé remporte la case. Une
égalité complète annule la naissance et aucun parent n'est débité.

Cette règle évite d'utiliser l'ordre d'insertion des joueurs, des équipes ou des
essences comme avantage de gameplay.

## Attribution au joueur

Quand plusieurs joueurs de l'équipe gagnante ont contribué, le propriétaire du
nouveau-né est choisi selon :

1. le plus grand nombre de parents fournis ;
2. la plus grande somme de reproductibilité fournie ;
3. en cas d'égalité complète, un départage reproductible basé sur le cycle et
   l'index de la case parmi les identifiants de joueurs triés.

Tous les parents de la proposition gagnante paient, même s'ils appartiennent à
des joueurs alliés différents. La reproductibilité du nouveau-né est le
minimum des scores restants de ses parents après les paiements du pas.

Le débit réel est un effet `attribute:add` sur `reproductionPoints`, appliqué
par `evolutionSystem` aux parents qui survivent au pas.

## Héritage des comportements de cellule

Chaque comportement porté par une cellule a un budget d'héritage
(`inheritanceRemaining`, initialisé depuis l'`inheritableScore` de sa
définition) : `0` ne se transmet pas, `-1` se transmet sans limite, toute
autre valeur est décrémentée à chaque transmission. Une naissance choisit
d'abord le parent ayant payé le coût le plus élevé pour cette naissance. Si
plusieurs parents ont payé la même valeur, l'un d'eux est désigné par le
cycle et l'index de la case, parmi les parents triés par index : le même sur
toutes les machines. Aujourd'hui tous les parents d'une proposition paient
le même coût, ce départage s'applique donc toujours. Le nouveau-né reçoit
ensuite uniquement les comportements héritables de ce parent. La portée de
semis (`seed-range:<n>`) est héritable sans limite ; `blind-seeding`, réservé
à la pose initiale, ne l'est pas.

Une carte peut fixer elle-même ce budget pour les pouvoirs qu'elle donne
(`CardDefinition.powerGenerations`) ; elle ne touche ni à la portée de semis
ni à la définition du pouvoir, que les autres cartes gardent.

Vitality donne de quoi payer des naissances : il ne se transmet pas
(`VITALITY_GENERATIONS`, `apps/shared/content/cards/PowerInheritance.ts`).
Hérité sans limite, chaque naissance paierait la suivante, et la mort des plus
vieilles libérerait toujours de la place.

Cette règle est dans `evolution/inheritance.ts`.
`inheritBehaviorSet` reçoit les contributions parentes sous la forme
`{ index, paidPoints }` et l'instantané des cellules ; le moteur de
compétition ne fait que calculer et exposer ces paiements
(`AcceptedBirth.parentContributions`).

## Exemple Mushroom / Turning mushroom

Dans la configuration suivante, en cases carrées, `e` est la case disputée,
`m` une cellule Mushroom et `t` un Turning mushroom, au premier pas de sa
suite (la case en dessous de lui) :

```text
0 t 0
m e m
0 m 0
```

Si les quatre cellules appartiennent à la même équipe, et que la famille
`mushroom` naît en croix (sa forme par défaut) :

- l'évolution de la famille en croix propose `e` avec quatre parents ;
- la suite du Turning mushroom (`turning-mushroom-sequence-birth`) propose
  aussi `e`, avec lui pour seul parent ;
- la croix est prioritaire : Mushroom passe avant Turning mushroom ;
- ses quatre parents paient, une fois chacun ;
- le joueur ayant fourni le plus de parents de la croix reçoit la cellule.

Les évolutions utilisent toujours l'instantané du début du pas. Une cellule
née pendant ce pas ne peut donc participer à un autre motif qu'au pas suivant.

## Appartenance aux équipes

L'équipe d'une cellule est son `teamId` (`../board/board.ts`), inscrit à sa
naissance ou quand une pose de joueur la reprend : la compétition lit ce
champ, pas le joueur. Une naissance d'évolution reçoit l'équipe de la
proposition gagnante.

## Fichiers responsables

- `apps/shared/content/essenceDefinitions.ts` : famille, priorité et
  comportements d'évolution d'une essence ;
- `evolution/generations.ts` : groupes famille/équipe et propositions de
  chaque essence ;
- `evolution/competition.ts` : arbitrage et coûts ;
- `evolution/inheritance.ts` : sélection du parent et transmission des
  comportements héritables ;
- `evolution/waypointRun.ts` : proposition d'une tête de course ;
- `evolution/merge.ts` : cases occupées après le pas ;
- `evolution/types.ts` : données échangées entre ces étapes ;
- `../systems/evolution.system.ts` : le système qui les enchaîne et applique
  le résultat à la carte.
