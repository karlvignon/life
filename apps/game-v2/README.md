# @life/game-v2

L'affichage 3D de Life : une scène Three.js et une interface React. Il
coexiste avec `apps/game` (PixiJS, 2D) ; les deux lisent le même client,
`apps/client`, et ne se lisent pas l'un l'autre.

```bash
npm run dev:v2       # http://localhost:8081, avec `npm run dev:server` à côté
npm run dev:v2:lan   # même chose, ouvert au réseau local
```

## Ce qui vient d'où

| Quoi                                                      | Où                             |
| --------------------------------------------------------- | ------------------------------ |
| noyau ECS, réplication, entrées, extractions, `AppFlow`   | `apps/client` (commun avec v1) |
| textes : clés et phrases                                  | `apps/client/code/Core/I18n`   |
| scène 3D, interface, thème                                | ici                            |
| règles du front React, et écarts au boilerplate Lonestone | `doc/README.md`                |
| règles du jeu, de l'ECS et des paquets                    | `docs/` (racine), §13          |

## Organisation

Une feature porte le même nom que dans `apps/client` (`Map`, `Cards`,
`Lobby`…). Elle range son affichage en deux styles :

```text
code/
  main.tsx                    entrée : AppFlow, React, i18n
  styles/globals.css          thème « sombre et organique » (Tailwind 4)
  ui/                         primitives shadcn (base-nova, Base UI)
  App/
    Game.ts                   une partie : scène, client, une frame par rafraîchissement
    registerGamePresentation.ts   les vues des features, dans l'ordre
    Types/GameUi.type.ts      ce que l'interface de la partie lit et demande
    components/               racine de l'interface, écran de partie, frontière d'erreur
  Core/
    Infrastructure/DomPlatform.ts   le DOM vu par le client (pointeur, touches)
    Rendering/ThreeStage.ts         renderer WebGL, caméra, lumières (`Stage`)
    Utilities/ViewStore.ts          modèle de vue publié par un système
    hooks/                          useViewStore, useTranslate
    components/                     cadre d'écran, panneau, notice
  <Feature>/
    view.ts                   porte d'affichage de la feature
    Rendering/                objets Three.js            ┐ style Life
    Systems/*Render.system.ts écrit la scène, publie     │ (PascalCase)
    Resources/*View.resource.ts                          ┘
    components/               composants React           ┐ style boilerplate
    hooks/  utils/                                       ┘ (kebab-case)
```

## Les deux moitiés d'une vue

- **La scène** est écrite par des systèmes de phase `Render`, comme en Pixi.
  Elle n'est pas en React : la frame reste `GameClient.frame()`, et le client
  tourne sans renderer dans les tests.
- **L'interface** est en React. Un composant ne lit jamais le monde ECS : un
  `*Render.system.ts` publie un modèle de vue dans un `ViewStore`, le
  composant le lit par `useViewStore` et renvoie ce que le joueur demande
  dans les files d'évènements de la feature (`defineFrameEvents`).
- **Le passage de l'une à l'autre** : la porte d'affichage d'une feature
  (`registerCardsView`…) rend ce que son interface lit et peut demander (ses
  `ViewStore`, ses files d'intentions). `registerGamePresentation` les réunit
  en un `GameUi`, que `Game` expose ; `GameScreen` le reçoit en prop et le
  distribue aux composants des features. L'interface naît et meurt avec la
  partie. Le panneau de debug (`GameUi.devTools`) n'existe que si la partie
  est lancée avec `devOptions.display.devUi`.
- **Le pointeur** : l'interface recouvre la scène sans lui prendre les clics.
  Seul un élément marqué `data-ui` les reçoit ; un clic dessus n'atteint pas
  la carte (`DomPlatform`).
- **Hors partie**, `AppFlow` décide de l'écran ; `App/components/app.tsx` le
  dessine. Pas de routeur.

Ces frontières sont vérifiées par ESLint : `life/three-only-in-views`,
`life/react-only-in-components`, `life/feature-boundaries`,
`life/package-boundaries`.

## Tests

Les vues attendent de la scène une `Stage` (scène, caméra, éclairage), pas un
renderer WebGL : `apps/tests/App/GameV2.integration.test.ts` monte tout
l'affichage sur une scène sans carte graphique et joue une partie par le
pointeur (visée par rayon, pose, caméra, modèles de vue publiés), en cases
carrées et hexagonales. Les géométries, les renderers et les utilitaires ont
leurs tests à côté d'eux.
