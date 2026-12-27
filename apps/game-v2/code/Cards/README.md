# Cards (affichage 3D)

La main de cartes du joueur actif, l'aperçu de pose et le créateur de carte.
L'état (main, sélection, créateur, faits de cartes) est celui de
`apps/client/code/Cards` ; ce dossier ne fait que le montrer et renvoyer ce
que le joueur demande.

## Ce qui est montré

| Quoi                                         | Où                                                  | D'après                                                      |
| -------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------ |
| main, carte sélectionnée, touche             | `components/card-hand.tsx`, `hand-card.tsx`         | `CardsUi.hand` (`CardHandViewModel`)                         |
| recto d'une carte                            | `components/game-card.tsx`                          | `CardViewData` (`presentCard`, commun)                       |
| motif d'une carte                            | `components/card-pattern.tsx` (SVG)                 | `utils/card-pattern-layout.ts`                               |
| pattern de naissance, à droite de la famille | `components/birth-pattern.tsx` (SVG)                | `CardViewData.birthPattern` : la forme de la partie en cours |
| créer une carte, vider                       | `components/hand-controls.tsx`                      | intentions `CardUiEvents`, `MapUiEvents`                     |
| refus d'une pose, carte gardée ou gagnée     | `components/play-notice.tsx`                        | `CardsUi.notice` (`advancePlayNotice`)                       |
| aperçu de pose dans la scène                 | `Rendering/PlacementPreview.renderer.ts` (Three.js) | `CardSelection.getPlacementPreview()`                        |
| modale du créateur de carte                  | `components/card-creator-dialog.tsx`                | `CardsUi.creator` (`presentCardCreator`, commun)             |
| pinceau : famille, essence, pouvoirs         | `components/creator-brush.tsx`                      | idem                                                         |
| grille de création, cliquable                | `components/creator-grid.tsx` (SVG)                 | `utils/creator-grid-layout.ts`                               |

## Règles

- **Deux systèmes** de phase `Render`. `cards.creator-render` publie le
  créateur tant qu'il est ouvert (`null` sinon), à chaque changement de sa
  révision. `cards.render` publie la main et le message dans leurs
  `ViewStore`, et dessine l'aperçu. La main n'est
  republiée que si elle, la sélection ou les touches ont changé ; ses cartes
  ne sont recalculées que si la main a changé.
- **Un pouvoir se montre par son icône** (`code/Plants/`), la même que sur la
  plante posée : liste du créateur, cellules dessinées, motif et légende
  d'une carte. La légende remplace alors le texte de règle, qui dit la même
  chose en lettres pour le client Pixi.
- **Le motif se dessine par `MapDisplay`**, comme la carte : chaque case du
  cadre est là où son décalage la mène, avec la forme de la grille. Aucune
  géométrie de case n'est écrite ici, ni pour le SVG ni pour la scène.
- **Une carte behavior ne ressemble pas à une plante** : papier blanc cassé et
  doré (`.paper`, `.paper-gold` dans les styles, qui retournent les couleurs du
  thème pour ce qu'ils contiennent), l'icône du pouvoir seule à la place du
  motif, les familles acceptées, aucune statistique. Dans la scène, un anneau à
  la couleur du pouvoir ceint les cases où il sera donné : un cercle autour de
  la case visée, puis la forme de la zone quand la capacité dépasse 1
  (`Rendering/ZoneContour.ts`). Une pastille « ×2 » dit la capacité.
- **L'aperçu montre ce qui sera posé** : un cube translucide par cellule de
  la projection (`projectCard`), à la taille d'une plante adulte
  (`plantSide`, de la vue de Map).
- **Un clic sur la main n'atteint pas la carte** : chaque carte et le panneau
  de commandes sont marqués `data-ui`. La place d'une carte dans la main ne
  bouge pas ; c'est la carte qui se soulève au survol, pour que le pointeur
  ne la perde pas.
- **La modale ne tient aucun état** : le dessin, le pinceau et le coût sont
  ceux de `CardCreator`. Sa grille a la forme des cases de la partie, comme
  le motif des cartes. Une primitive (modale, liste) se monte hors de
  l'interface : `DomPlatform` compte comme interface tout ce qui n'est pas la
  scène, donc un clic dans la modale n'atteint pas la carte.
- **Les composants n'émettent que des intentions** (`card:select`,
  `card:discard`, `card-creator:*`, `map:clear`) ; les systèmes d'entrée de Cards décident.

## Tests

`utils/card-pattern-layout.test.ts`, `utils/creator-grid-layout.test.ts` et
`Rendering/PlacementPreview.renderer.test.ts` (contrat commun carré /
hexagonal) ; la main publiée, la pose, le refus et la création d'une carte
de bout en bout dans
`apps/tests/App/GameV2.integration.test.ts`.
