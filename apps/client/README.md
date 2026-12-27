# @life/client

Le client de Life sans son affichage : noyau ECS, réplication de la partie,
entrées du joueur, extractions pour le rendu et enchaînement des écrans
(`code/App/AppFlow.ts`). Rien ici ne charge un renderer : un affichage lit ce
paquet, jamais l'inverse.

| Affichage      | Ce qu'il ajoute                                                                       |
| -------------- | ------------------------------------------------------------------------------------- |
| `apps/game`    | les vues PixiJS de chaque feature (`view.ts`, `Rendering/`)                           |
| `apps/game-v2` | les vues Three.js de chaque feature, et une interface React (`components/`, `hooks/`) |

Une feature porte le même nom ici et dans ses affichages (`code/Map`,
`apps/game/code/Map`, `apps/game-v2/code/Map`) : son état et ses entrées sont ici (`main.ts`), sa vue
là-bas (`view.ts`). Le contrat de chaque feature est dans son `README.md` ;
celui du socle dans `code/Core/README.md`.

Aucune phrase n'est écrite ici : le code rend des `Message`, que chaque
affichage traduit (`code/Core/README.md`, « Textes »).

Les frontières sont vérifiées par ESLint (`scripts/eslint-life-plugin.mjs`) et
décrites dans `docs/ARCHITECTURE.md` §13.
