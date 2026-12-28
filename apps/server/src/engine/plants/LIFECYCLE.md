# Cycle de vie d'une cellule

Ce document décrit le cycle de vie réel d'une cellule tel que le moteur
l'exécute : les systèmes de `../systems/`, appelés dans l'ordre par
`GameEngine.step` (`../engine.ts`). Une case de la grille est soit **vide**,
soit occupée par une cellule **vivante** : un `CellState` de
`state.board.cells` (`../board/board.ts`), avec son essence et ses données.

Un client ne rejoue rien de ce qui suit : il reçoit le résultat, cellule par
cellule, dans l'état de la partie. Dans ce document, un chemin relatif part
de ce dossier (`apps/server/src/engine/plants/`) ; les autres sont donnés
depuis la racine du dépôt.

## État d'une cellule vivante

Une cellule vivante possède :

- une essence (`essenceId`), qui définit ses propriétés initiales et ses
  règles d'évolution, de météo et de cycle de vie ;
- ses bases d'attributs : `life`, `maximumLife` et `reproductionPoints` ;
- un joueur propriétaire et son équipe (`playerId`, `teamId`) ;
- des comportements propres, éventuellement hérités de ses parents
  (`behaviors`) ;
- son cycle de naissance (`bornAtCycle`), d'où se déduit sa pousse ;
- un `lifeId`, unique pour son incarnation actuelle.

Le `lifeId` identifie une vie, et non une position. Une cellule qui meurt puis
renaît sur la même case reçoit donc un nouvel identifiant. Il permet notamment
de rattacher les effets et les modificateurs à la cellule qui les a produits,
et il est le même dans le moteur et chez les clients.

`state.board.cells` est indexé par case : il dit quelle case est occupée.

## Vue d'ensemble

```text
Case vide
   │
   │ pose d'un joueur, naissance d'évolution, effet de hook ou spore
   ▼
Naissance ── onAppear, onBirth ──► effets mis en file puis résolus
   │
   ▼
Cellule vivante
   │
   ├── à chaque cycle : évolution, météo, onCycle
   │
   ├── survie ────────────────────────────────┐
   │                                          │
   └── dégâts, évolution, météo, remplacement │
       ▼                                      │
     Mort ── onDeath ──► effets résolus       │
       │                                      │
       ▼                                      │
     Case vide ◄──────────────────────────────┘
```

## 1. Naissance

Une nouvelle incarnation est créée dans les cas suivants :

- pose par un joueur (commande `playCard`, `../commands/playCard.ts`) ;
- naissance produite par les règles d'évolution (`evolutionSystem`) ;
- effet de cycle de vie `spawn-essence` ;
- germination d'un spore (`sporeSystem`, voir « Spores »).

Toutes passent par `createCell` puis `insertCell` (`../board/board.ts`). La
naissance pose l'essence, les bases, le propriétaire et les comportements,
attribue un nouveau `lifeId` et marque la cellule `newborn` et `appearing`.
`lifecycleSystem` exécute alors ses comportements `onAppear` puis `onBirth`,
et retire les marques. Une cellule posée par un joueur ou née de l'évolution est sur la
carte aussitôt ; celle que fait naître un effet prend sa case tout de suite
mais n'existe qu'à la fin de la résolution (voir « Cascade »).

Une carte ne se joue **jamais sur une cellule vivante**, quelle que soit son
essence ou son équipe. Un motif qui en recouvre ne pose que sa différence :
ses cases vides reçoivent une cellule, les cases vivantes restent comme elles
sont (`freeTargets`, `../board/placement.ts`). Seules les cases posées
comptent pour la portée de semis, et la carte coûte son prix entier. Un motif
sans aucune case vide est refusé (`CELL_OCCUPIED`). Seul un effet
`spawn-essence` dont la collision vaut `replace` remplace une cellule :
l'occupante meurt d'abord, effets de mort compris, puis la nouvelle naît.

### Pousse

Une famille peut avoir une durée de pousse (`growthCycles`, réglée au
lancement). Tant qu'une cellule pousse (`./growth.ts`, sur les règles de
`apps/shared/content/growth.ts`) :

- sa reproductibilité effective vaut 0 : elle ne paie aucune naissance ;
- ses `onAppear` ont lieu : c'est le seul déclencheur qui n'attend pas ;
- ses autres comportements sont sans effet : pas de `onCycle` ni de `onDeath`,
  et ses `onBirth` attendent sa taille adulte (elle reste `newborn` jusque-là) ;
- ses modificateurs innés n'agissent pas.

Le cycle où elle devient adulte, `growthSystem` fait rétablir ses invariants
par le moteur d'attributs. Une famille sans pousse est adulte dès sa
naissance.

### Naissance par évolution et héritage

Lors d'une naissance d'évolution, `evolutionSystem` enchaîne ces étapes,
des fonctions pures de `./evolution/` :

1. arbitrer les propositions concurrentes de naissance
   (`resolveBirthCompetition`, voir
   [`BIRTH_COMPETITION.md`](./BIRTH_COMPETITION.md)) ;
2. choisir les comportements hérités (`inheritBehaviorSet`) ;
3. débiter le coût de reproduction des parents qui survivent au pas, par un
   effet `attribute:add` sur `reproductionPoints` ;
4. initialiser la reproductibilité du nouveau-né au minimum de ce qui reste
   à ses parents ;
5. attribuer le propriétaire déterminé par l'arbitrage, et faire naître la
   cellule avec ses comportements hérités, avant tout `onAppear` ou `onBirth`.

Une règle peut donner elle-même un état à un comportement du nouveau-né
(`EvolutionBirth.behaviorState`) : il est posé après l'héritage, et retiré
des parents de la naissance. Seule la course vers un waypoint s'en sert
aujourd'hui (voir « Course vers un waypoint »).

Tout se calcule sur l'instantané pris au début de l'évolution : les parents
qu'elle élimine sont encore là pendant l'héritage. Ils ne meurent pas
sur-le-champ : ils sont condamnés (`state.plants.condemned`) et restent en
vie jusqu'à `lifecycleSystem`.

## 2. Déroulement d'un cycle

Un pas du moteur ouvre au plus un cycle. Les systèmes d'un cycle sont appelés
à chaque pas et se gardent eux-mêmes (`if (!state.clock.cycleOpened) return;`) :
ils ne font quelque chose que le pas où un cycle s'ouvre. Leur ordre est
celui de `GameEngine.step` : l'entretien du cycle, les commandes des joueurs,
puis `growthSystem`, `evolutionSystem`, `weatherEffectsSystem`,
`sporeSystem` et `lifecycleSystem`. `sporeSystem` et `lifecycleSystem`
tournent à chaque pas.

### 2.1 Expiration des modificateurs

Avant les commandes (`modifierExpirationSystem`), les modificateurs
temporaires arrivés à expiration sont retirés. Une cellule qui
en portait un sur sa vie maximale voit sa vie ramenée sous son nouveau
plafond (voir « Invariants »).

### 2.2 Évolution et reproduction

`growthSystem` rétablit d'abord les invariants des cellules devenues adultes
à ce cycle.

`evolutionSystem` fige ensuite l'état des cellules (essence, reproductibilité
effective, propriétaire, comportements) et regroupe les cellules
compatibles par famille et par équipe. Chaque essence propose ses
survivants, ses morts et ses naissances (`./evolution/generations.ts`).

Puis les compétitions de naissance sont arbitrées
(`./evolution/competition.ts`), les comportements hérités choisis
(`./evolution/inheritance.ts`), les générations fusionnées
(`./evolution/merge.ts`), et le résultat appliqué :

- les coûts de reproduction sont débités ;
- les cellules que l'évolution ne conserve pas sont condamnées ;
- les naissances acceptées sont posées sur la carte.

Une évolution ne remplace jamais directement une cellule vivante par une autre
essence : une case déjà occupée ne peut pas recevoir une naissance d'évolution.

#### Rejetons

Un arbre ne naît d'aucun motif : chaque arbre en fait naître un autre à côté
de lui (`evaluateSapling`, `./evolution/generations.ts` ; règle
`evolution.sapling` de l'essence `tree`).

- **Quand.** Tous les `TREE_SAPLING_CYCLES` cycles, comptés depuis la taille
  adulte de l'arbre : chacun a son propre rythme.
- **Où.** Sur l'une des cases libres à côté de lui (`adjacentOffsets` : quatre
  en cases carrées, six en cases hexagonales), tirée du cycle et de sa place :
  la même partie rejoue pareil. Sans case libre, il attend la fois suivante et
  ne paie rien.
- **Combien.** C'est une naissance comme une autre : arbitrage, coût de
  reproduction, héritage et pousse. Une lignée s'éteint quand elle n'a plus
  de reproductibilité.

Le silence ne l'arrête pas : il coupe les pouvoirs, pas la reproduction.

#### Floraison

Un Bloom ne suit aucune forme : il fleurit quand il n'est pas seul
(`evaluateBloom`, `./evolution/generations.ts` ; règle `evolution.bloom` de
l'essence `mushroom-bloom`).

1. Une case libre qui touche au moins `minimumParents` Blooms d'une équipe,
   adultes et encore fertiles, propose une naissance. Tous sont ses parents.
2. La naissance passe par la compétition, comme une autre : ses parents
   paient s'ils la gagnent.
3. Gagnée, elle appelle un second tour (`./evolution/offshoots.ts`), au même
   cycle : chaque parent fait un rejeton sur une case libre à côté de lui. Le
   prix déjà payé vaut pour les deux naissances ; un parent sans place est
   remboursé.

Une cellule peut être parent de plusieurs floraisons au même cycle, et paie
pour chacune. Ses petits partent avec ce qui lui reste : c'est la
reproductibilité qui arrête une colonie. Rien n'est noté sur les parents entre
les deux tours, et le silence n'y change rien.

#### Course vers un waypoint

Le Sprout 2 ne naît d'aucun motif : il court vers le waypoint de son joueur
(`./evolution/waypointRun.ts` ; règle `evolution.waypoint-run` de l'essence,
comportement `cell.waypoint-runner` de la cellule).

Une course n'a qu'une **tête** : la cellule qui porte l'état `runner`. Les
cellules qu'elle laisse derrière elle sont sa **traînée** : elles gardent le
comportement, sans état, et ne font plus rien.

1. Une tête est prête quand elle a `bufferCycles` cycles d'âge
   (`cycle - bornAtCycle`). Rien n'est compté ni réécrit d'un cycle à
   l'autre : une tête ne fait naître qu'une fois, son âge suffit.
2. Prête, elle lit le waypoint de son joueur (`state.board.waypoints`). S'il
   a été posé ou déplacé depuis son dernier cap (`revision` différente), elle
   prend un **cap** : la droite qui part de sa case vers lui, donnée par le
   plus petit décalage entier qui pointe de ce côté. Sinon elle garde son
   cap. Sans cap ni waypoint, elle attend. Posé sous elle, un waypoint est
   tenu pour atteint : elle garde son cap.
3. Son but est la première case libre de sa droite, après le rang qu'elle y
   a atteint. La droite passe par le waypoint et continue au-delà : une
   course n'a aucune notion d'arrivée.
4. Si rien d'autre que des cellules de son essence et de son équipe ne l'en
   sépare, elle y va par la droite. Sinon elle prend le plus court chemin
   qui contourne tout le reste (`MapGrid.findContourningPath`). Aucun
   chemin : elle reste prête, et réessaie au cycle suivant.
5. Elle propose la première case de ce chemin qui n'est pas une cellule de
   son essence et de son équipe : elle traverse les siennes au lieu de les
   longer. Elle en est le seul parent, et paie le coût de reproduction.
6. Naissance acceptée : le nouveau-né reçoit l'état `runner` et le cap (son
   rang avance s'il est né sur la droite), la tête perd le sien. Naissance
   refusée par la compétition : la tête reste prête.

Ce qui arrête une course est sa reproductibilité : chaque tête paie, et son
nouveau-né part avec ce qu'il lui reste. Le bord de la carte l'arrête aussi.

Seule cette règle désigne une tête : une cellule née d'une tête par une
autre voie (spore, effet) hérite du comportement sans état, donc en traînée.
L'état ne porte jamais la case du waypoint, seulement le cap et la
`revision` : les comportements d'une cellule sont publics, le waypoint non.

### 2.3 Météo

`weatherEffectsSystem` passe après l'évolution : il voit ses nouveau-nés et
ses condamnées. Chaque cellule non condamnée applique les répercussions météo
définies par son essence (`./weatherEffects.ts`). Les modificateurs présents
sur sa case transforment d'abord les valeurs météo (`degrees`,
`windStrength`), puis l'essence en tire un effet `damage` ou `heal`, appliqué
comme n'importe quel autre effet. Il n'a pas de cellule source : un coup de
la météo ne se détourne pas vers un gardien (voir « Garde »).

Une cellule que cet effet laisse sans vie est condamnée à son tour.

La condition de survie porte sur une vie **strictement positive**. Une valeur
de vie égale à zéro signifie donc la mort.

### 2.4 Spores

Un spore est posé sur une case libre (`state.board.spores`, par index de
case) et appartient à l'équipe de la plante qui l'a déposé. Il n'a ni vie ni
comportement. Une case porte une cellule ou un spore, jamais les deux :
`dropSpore` refuse une case occupée, et `insertCell` efface le spore de la
case où une cellule arrive, quelle que soit son équipe (`../board/board.ts`).
Ses valeurs sont dans `apps/shared/content/spores.ts`.

- **Dépôt.** L'effet `drop-spore` d'un `onDeath` (pouvoir Spore,
  `apps/shared/content/cards/CardPower.ts`) laisse un spore sur chaque
  case visée qui est dans la grille, sans cellule et sans naissance en
  attente. Un spore déjà là est remplacé : le dernier déposé l'emporte. Comme
  tout effet de mort, il n'a pas lieu si la plante meurt avant sa taille
  adulte.
- **Forme du dépôt.** Elle est celle des cibles de l'effet : `sporeBehavior`
  (`CardPower.ts`) en fait un comportement depuis une liste de décalages. Le
  pouvoir Spore dépose le long des cases à côté de la plante
  (`sporeDropOffsetsOf` : une croix en cases carrées, une étoile à six
  branches en cases hexagonales).
- **Germination.** `sporeSystem` passe avant `lifecycleSystem`. Une cellule
  qui devient adulte (`comesOfAge`, `./growth.ts`) fait pousser sa pareille
  sur chaque spore de son équipe posé sur l'une des cases à côté d'elle
  (`sporeGerminationNeighborsOf` : ses quatre voisines directes en cases
  carrées, sans diagonale ; ses six voisines en cases hexagonales), et le
  consomme (`./spores.ts`). Le spore d'une autre équipe ne bouge pas. Une
  cellule condamnée par ce cycle ne fait rien germer.
- **Qui fait germer.** Seulement une cellule dont l'origine est admise
  (`SPORE_GERMINATING_ORIGINS`) : par défaut `card`, la plante qu'un joueur a
  posée. Chaque cellule garde son origine toute sa vie (`CellState.origin`,
  `apps/shared/content/cellOrigins.ts`) : `card`, `evolution`, `effect`
  (`spawn-essence`), `spore` ou `fixture`. Une carte ne se joue jamais sur
  une cellule vivante : aucune ne change d'origine en cours de vie. L'origine
  reste dans le moteur : elle n'est pas répliquée.
- **La pareille.** Même essence, même joueur. Ses
  comportements se transmettent comme à une naissance
  (`inheritBehaviorInstances`) ; sa vie et sa reproductibilité sont celles de
  départ de son essence. C'est une naissance comme une autre : `newborn`,
  nouveau `lifeId`. Son origine est `spore`, pas celle de la plante qui l'a
  semée.
- **« Devenir adulte »** arrive une fois dans une vie : le pas où une cellule
  qui pousse atteint sa taille adulte, ou le pas de sa naissance pour une
  famille sans pousse. Un spore posé à côté d'une plante déjà adulte attend
  donc la suivante.
- **Pas de chaîne.** La pareille a le spore pour origine : devenue adulte,
  elle ne fait rien germer. Une ligne de spores ne se remonte donc pas toute
  seule, il faut poser une plante à côté de chaque spore à faire pousser.
  Admettre l'origine `spore` rouvre la chaîne : la ligne se remonte alors
  d'une plante à la suivante, au rythme de leur pousse, ou dans le pas même
  pour une famille sans pousse.
- Un spore déposé pendant un pas n'agit qu'à partir du suivant : les morts
  du pas passent après la germination.

### 2.5 Effets de cycle de vie

`lifecycleSystem` passe en dernier et résout tout en cascade
(`./lifecycle.ts`) :

1. **`onCycle`** des cellules déjà vivantes au début du cycle. Une cellule
   née pendant ce pas n'en reçoit pas avant le cycle suivant. Les
   comportements de l'essence sont évalués avant les comportements propres à
   la cellule. Un `onCycle` peut n'agir que tous les `every` cycles.
2. **`onAppear`** des cellules marquées `appearing`, dont les naissances
   d'évolution de ce pas, et des pouvoirs qu'une carte vient de greffer. Une
   seule fois par cellule, qu'elle pousse encore ou non. Ces effets sont
   résolus avant la suite : une nouveau-née qu'ils tuent n'a pas de `onBirth`.
3. **`onBirth`** des cellules marquées `newborn` et des pouvoirs greffés, une
   fois la cellule adulte.
4. **Morts** : les cellules condamnées par l'évolution ou la météo exécutent
   leurs `onDeath`, puis sont retirées.
5. Les cellules qu'un invariant d'attribut a laissées sans vie meurent de la
   même façon.

Un comportement `removeOnCast` (pouvoir Thornburst) quitte la cellule dès
qu'une de ces phases le déclenche, même muet sur une case silencée : son
effet a lieu, mais la cellule ne le porte plus et peut le recevoir de nouveau.
Elle le garde dans `bequest`, que le moteur seul connaît : ses descendantes en
héritent comme s'il était encore là (`heritageOf`, `../board/board.ts`), avec
le même budget d'héritage. Un comportement d'essence n'est jamais retiré.

Les effets produits sont placés dans une file et résolus dans leur ordre de
création.

Une cellule réduite au silence n'exécute aucun de ces hooks (voir
« Silence »).

Hors d'un pas de cycle, `lifecycleSystem` agit quand même s'il reste des
nouveau-nés ou des cellules vidées de leur vie : une cellule posée par un
joueur exécute ses `onAppear` et `onBirth` au pas où elle
apparaît, sans attendre le cycle suivant.

## 3. Mort

La transition de mort (`LifecycleResolution.kill`) suit cet ordre :

1. noter la cellule morte pour la résolution en cours : elle ne reçoit plus
   d'effet ;
2. exécuter ses comportements `onDeath` et mettre leurs effets en file ;
3. la retirer de la carte : sa case est libre tout de suite ;
4. résoudre la file d'effets ;
5. à la fin de la résolution (`settle`), retirer les modificateurs dont la
   durée dépend de son `lifeId` et ceux qu'elle portait.

Une cellule meurt dans les situations suivantes :

| Origine      | Situation                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| dégâts       | un effet instantané laisse la cellule sans vie, ou un invariant ramène sa vie à zéro (vie maximale tombée à zéro) |
| évolution    | les règles d'évolution ne conservent pas la cellule                                                               |
| météo        | l'effet météo laisse la cellule sans vie                                                                          |
| remplacement | un effet `spawn-essence` de collision `replace` prend sa case                                                     |

« Sans vie » n'est décidé qu'à un endroit : le moteur d'attributs le signale
(`EffectOutcome.lethal` pour un effet, `state.attributes.depleted` pour un
invariant) et `lifecycleSystem` fait mourir la cellule, hooks de mort compris. Aucune
règle de jeu ne compare elle-même `life` à zéro.

La cellule donnée à `onDeath` reste lisible une fois sa case libérée. Chaque
effet garde sa source : identité (`lifeId`), position, essence, propriétaire
et comportements.

## 4. Effets

Les hooks `onAppear`, `onBirth`, `onCycle` et `onDeath` sont purs
(`./lifecycleEffects.ts`) : ils lisent la cellule et un lecteur de l'essence
présente sur une case, puis retournent des effets. La météo et la
reproduction décrivent leurs conséquences de la même façon.

Tout effet sur un attribut passe par un point d'entrée unique, `applyEffect`
(`../attributes/effects.ts`), avec la case visée, la cellule qui l'occupe et,
s'il y en a une, la cellule source. Il rend un `EffectOutcome` : appliqué ou
non, ampleur réelle, létal ou non, les gardiens que le coup a laissés sans
vie (`collateral`), et le modificateur à poser ou à retirer. Aucune règle de
jeu n'écrit un attribut elle-même : `life`, `maximumLife` et
`reproductionPoints` ne s'écrivent que dans `../attributes/writes.ts`.

| Effet             | Nature     | Résultat                                                                                                                                                                                                                                                     |
| ----------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `spawn-essence`   | monde      | crée une cellule si la cible est vide, ou la remplace si la collision vaut `replace`; l'option `inheritSourceBehaviors` transmet les behaviors héritables de la source                                                                                       |
| `drop-spore`      | monde      | laisse sur la case visée un spore de l'équipe de la source, si la case est dans la grille, sans cellule et sans naissance en attente ; remplace le spore qui s'y trouvait (voir « Spores »)                                                                  |
| `damage`          | instantané | porte un coup (`applyHit`) : la part gardée passe aux gardiens de la cible, puis chaque part est réduite par la `damageResistance` courante de celle qui la reçoit (`resolveDamage` : 1 annule, 0.5 divise par deux) et retirée à sa `life`                  |
| `heal`            | instantané | rend de la vie sans dépasser `maximumLife` courant                                                                                                                                                                                                           |
| `attribute:add`   | instantané | ajoute une valeur à la base de `life`, `maximumLife` ou `reproductionPoints`, dans les bornes de l'attribut                                                                                                                                                  |
| `modifier:add`    | à durée    | pose un modificateur : sur la case visée pour un attribut de case (`degrees`, `windStrength`, `guard`, `silence`), même vide, et sur sa cellule pour un attribut de cellule (`maximumLife`, `damageResistance`, `seedRange`), sans suite si la case est vide |
| `modifier:remove` | à durée    | retire les modificateurs de ce nom sur la case visée et sur sa cellule                                                                                                                                                                                       |

Un effet instantané écrit une base, une fois. Un modificateur ne touche
jamais la base : la valeur courante d'un attribut vaut
`(base + Σ add) × (1 + Σ percent)`, bornée par sa définition
(`apps/shared/content/attributes.ts`, `apps/shared/content/modifiers.ts`). Elle ne dépend pas de l'ordre de pose.
`life` et `reproductionPoints` sont des ressources : elles ne reçoivent que des
effets instantanés, leur valeur courante est leur base.

Les effets instantanés s'appliquent tout de suite. La pose et le retrait d'un
modificateur sont différés à la fin de la résolution : un modificateur posé
pendant un pas agit à partir du suivant.

### Garde

Un coup suit toujours les trois mêmes étapes (`applyHit`,
`../attributes/writes.ts`) : détourner, atténuer, appliquer.

`guard` est un attribut de case, de base 0 : la part d'un coup détournée de
la cellule qui occupe la case, plafonnée par sa définition
(`ATTRIBUTES.guard.maximum`). Garder une case, c'est y poser un modificateur
`guard` par un effet `modifier:add` ordinaire ; aucun comportement n'est
propre à la garde. Le pouvoir de carte `Guardian` le fait sur les cases
voisines, à la taille adulte.

Qui encaisse à la place de la cible se lit dans ces modificateurs
(`guardOf`, `../attributes/guard.ts`) : leur auteur, s'il est encore sur sa
case, en vie, de la même équipe que la cible, et que ce n'est pas elle. Les
autres modificateurs `guard` de la case ne comptent pas.

- Seul un coup porté par une cellule se détourne. Un effet sans cellule
  source (météo) frappe sa cible en entier.
- La part détournée se répartit entre les gardiens au prorata de ce que
  chacun apporte (`splitDamage`, `apps/shared/content/effects.ts`). La
  somme des parts vaut le coup.
- Chaque part est réduite par la `damageResistance` de celle qui la reçoit :
  un gardien résistant encaisse mieux la sienne.
- Une part détournée ne l'est pas une seconde fois : deux gardiens voisins
  ne se renvoient pas un coup.
- Un gardien que sa part laisse sans vie meurt dans la même cascade, hooks
  de mort compris ; sa garde tombe avec lui à la fin de la résolution.

### Silence

`silence` est un attribut de case, de base 0, sans plafond. Une cellule est
réduite au silence quand le `silence` de sa case est positif (`isSilenced`,
`../attributes/silence.ts`, seul lecteur de l'attribut). Réduire une case au
silence, c'est y poser un modificateur `silence` par un effet `modifier:add`
ordinaire ; aucun comportement n'est propre au silence. Le pouvoir de carte
`Silencer`, réservé aux champignons, le fait sur les cases voisines, à la
taille adulte, tant qu'il vit.

Une cellule silencée n'a plus de pouvoir : `createLifecycleResolution`
(`./lifecycle.ts`) n'empile aucun de ses hooks, au même endroit que pour une
cellule qui pousse. Sont coupés ses `onAppear`, `onBirth`, `onCycle` et `onDeath`,
qu'ils viennent de son essence ou d'un pouvoir de carte.
Elle vit, pousse, se reproduit et meurt comme avant, et ses modificateurs
innés agissent toujours.

- Le silence est celui du lieu, pas d'une cellule : alliée ou ennemie, déjà
  là ou née plus tard, toute cellule de la case est silencée. Le Silencer
  vise ses voisines, pas sa propre case.
- Un `onAppear` ou un `onBirth` manqué est perdu : la cellule cesse d'être `newborn` comme
  une autre, et son effet de naissance ne revient pas quand le silence
  tombe. Un Guardian devenu adulte à côté d'un Silencer ne gardera jamais.
- Le silence bloque un déclenchement, pas ce qui est déjà posé : un
  modificateur tient tant que sa source vit, silencée ou non. Deux
  Silencers voisins devenus adultes au même pas se silencent donc l'un
  l'autre ; devenu adulte après, le second ne silence personne.
- Comme tout modificateur, le silence agit à partir du pas qui suit sa
  pose, et tombe à la fin du pas où sa source meurt : le cycle de cette
  mort est encore silencieux.
- Plusieurs silences se cumulent : la case reste silencée tant qu'il en
  reste un.

### Durée, empilement, retrait

Un modificateur à durée vit `cycles` cycles, tant que sa cellule source est
en vie (`while-source-alive`, par défaut), ou sans échéance (`permanent`). Un
modificateur porté par une cellule disparaît toujours avec elle.

Empilement : un même nom (`key`), posé par la même source sur la même cible,
**remplace** le précédent et repart pour sa durée entière. Une cellule qui
repose son modificateur à chaque cycle n'en a donc jamais qu'un. Des sources
ou des noms différents se cumulent.

Les modificateurs innés (comportements `cell.modifiers`) ne sont pas stockés :
ils agissent tant que la cellule porte le comportement et qu'elle est adulte.

### Invariants

Le moteur les tient à chaque écriture, quelle que soit la règle qui la
demande :

- `life` reste entre 0 et `maximumLife` courant ; `reproductionPoints` et
  `maximumLife` ne descendent pas sous 0 ;
- quand `maximumLife` courant baisse (base réduite, modificateur posé, retiré
  ou échu, source morte, modificateurs innés qui s'activent à la taille
  adulte), `life` est ramenée sous le nouveau plafond. Elle n'est pas rendue
  si le plafond remonte ;
- une cellule ne naît pas hors de ces bornes : la création est refusée.

### Cascade

Les effets peuvent en déclencher d'autres : un dégât qui tue exécute aussitôt
les `onDeath` de sa victime, qui peuvent à leur tour blesser, soigner ou
faire naître. La file est vidée jusqu'à stabilisation. Un budget de sécurité
limite la cascade à `max(1000, largeur × hauteur × 20)` effets afin d'éviter
une boucle infinie.

Une cellule née d'un effet pendant une résolution prend sa case tout de
suite, mais n'est ni lisible ni remplaçable avant la fin de la résolution :
ses `onAppear` et `onBirth` s'exécutent au pas suivant, où ils peuvent à leur tour produire
des effets.

Un effet visant une position hors de la carte est ignoré. Les dégâts et soins
sur une case vide sont également ignorés.

## 5. Cas particulier hors cycle normal

Vider la carte (commande `clearMap`, `../commands/clearMap.ts`) retire toutes
les cellules, tous les spores et efface tous les modificateurs, **sans
exécuter `onDeath`**.
Ce n'est pas un événement de gameplay.

Chez un client, aucune règle ne tourne : sa réplique recrée ou retire les
cellules que le moteur a décidées (`applyCellChanges`, dans
`apps/client/code/Map/Storage/CellReplication.ts`), sans `onAppear`, `onBirth` ni `onDeath`.

## 6. Réplication et rendu

Aucune règle de jeu ne prévient un observateur. Le moteur note seulement ce
qu'un pas a touché : les cases (`state.board.touched`), les spores
(`state.board.touchedSpores`) et les modificateurs
(`state.attributes.touched`), que `GameEngine.step` rend dans son résultat
(`touchedCells`, `touchedSpores`, `touchedModifiers`) et vide.

- La room recopie ces cases, ces spores et ces modificateurs dans l'état de
  la partie (`syncMatch`, `apps/server/src/rooms/sync/match.sync.ts`).
- Chez le client, ce qui a changé est appliqué par `net.replication-apply`,
  puis l'extraction de la carte (`map.render-extraction`) redessine les
  cellules concernées et leur jauge, et `map.spores-extraction` les spores.

Un changement de reproductibilité ou un modificateur météo ne redessine rien
sur la carte ; l'infobulle d'une case liste ses modificateurs avec leur
source, leur nom et leur durée restante.
