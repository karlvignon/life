# DevTools (affichage 3D)

Le panneau de debug : mesures de frame, météo forcée, réglages de la partie,
sortie. Tout son comportement est celui de `apps/client/code/DevTools`
(évènements, `dev-tools.ui-input`, `dev-tools.ui-extraction`, vue extraite
`DevUIViewData`) ; ce dossier ne fait que le montrer en React.

`registerDevToolsView(runtime)` (`view.ts`) s'appelle en dernier, et seulement
si `devOptions.display.devUi` est activé (`registerGamePresentation`). Elle
rend `DevToolsUi`, que `GameUi.devTools` porte (`null` sans panneau).

- **Deux magasins.** Les mesures changent à chaque frame, les réglages
  presque jamais : `dev-tools.panel-render` publie `stats` (FPS, temps de
  rendu) et `settings` (le reste de `DevUIViewData`) séparément, chacun avec
  sa comparaison. Seule la ligne des mesures (`components/dev-stats.tsx`) se
  redessine en continu.
- **Aucun réglage gardé.** Un curseur ou une bascule montre l'état de la
  partie et émet une demande dans `DevUiEvents` ; sa position ne change que
  quand l'état revient. Un curseur va de 0 à 1 : c'est le code commun qui en
  fait une vitesse, un vent ou une température (`denormalize`).
- **Le pliage est du CSS.** L'en-tête émet `panel:toggle` ; le corps suit
  `DevUIViewData.open` par une transition de sa rangée de grille. Replié, il
  est `inert` : ni clic, ni tabulation. (`PanelFold.ts`, l'animation de
  l'affichage Pixi, n'a pas d'équivalent ici.)
- **Deux panneaux** sur la même coquille (`components/dev-panel.tsx`) : les
  réglages (`dev-tools-panel.tsx`) et, dessous, les behaviors
  (`dev-behaviors-panel.tsx`), dont le bouton + met la carte en main, à la
  capacité choisie au-dessus de la liste. Chacun se replie à part. La
  corbeille qui retire une carte behavior est sur la carte, dans la main :
  `GameScreen` ne la donne à `CardHand` que si ce panneau existe.
- **Les panneaux se partagent la place qui reste** sous le score, dans la
  colonne de gauche de `GameScreen` ; leur corps défile quand l'écran est trop
  bas.
- « Render CPU » mesure les systèmes de phase `Render`, pas le dessin de la
  scène par la carte graphique (`ThreeStage.render`, après la frame).

Le curseur est la primitive `code/ui/slider.tsx` (Base UI). Les overlays que
le panneau allume (scores de reproductibilité, couleurs d'équipe) sont
dessinés par la vue de la carte : voir `../Map/README.md`.

## Tests

`apps/tests/App/GameV2.integration.test.ts` : le panneau n'existe que si la
partie est lancée avec lui ; ses demandes (vitesse, météo, cartes gratuites,
overlays, carte behavior, pliage, départ) changent la partie et reviennent dans `settings` ;
`settings` ne réveille l'interface que si un réglage change.
