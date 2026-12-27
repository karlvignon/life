# Doc front de `game-v2`

`apps/game-v2` suit deux textes :

- **`docs/` de Life** (à la racine du dépôt) pour tout ce qui touche au jeu : l'ECS, les phases, les features, les frontières entre paquets. C'est lui qui gagne en cas de conflit.
- **Les lignes directrices front du boilerplate Lonestone** pour l'interface React : structure des composants, nommage, shadcn, formulaires, i18n.

## Ce qui est copié

`boilerplate/` est une copie conforme de cinq pages de `lonestone-boilerplate`, prises au commit `4f8e0d7` (dossier `apps/documentation/src/content/docs/`). Rien n'y est modifié : pour mettre la copie à jour, recopier les fichiers.

| Fichier                                           | Ce qu'on y lit                                      |
| ------------------------------------------------- | --------------------------------------------------- |
| `boilerplate/references/frontend.mdx`             | les règles du front : dossiers, shadcn, formulaires |
| `boilerplate/references/general.mdx`              | nommage, TypeScript, fonctions, tests, commentaires |
| `boilerplate/references/0_documentation.mdx`      | comment la doc du boilerplate est rangée            |
| `boilerplate/explanations/0_designphilosophy.mdx` | la charge cognitive, pourquoi ces règles            |
| `boilerplate/explanations/1_architecture.mdx`     | la pile technique du boilerplate                    |

Les liens internes de ces pages (`/lonestone-boilerplate/...`) pointent vers le site de doc du boilerplate ; ils ne mènent nulle part ici.

## Ce qu'on applique

- **shadcn `base-nova` sur Base UI** (`@base-ui/react`), composition par la prop `render`, jamais `asChild` ni `@radix-ui/*`. Les primitives sont dans `code/ui/`, ajoutées par la CLI shadcn (`components.json`) ; `slider.tsx` est écrit à la main sur le modèle `base-nova`. Les variantes `data-horizontal:` et `data-vertical:` qu'elles utilisent sont déclarées dans `code/styles/globals.css` (Base UI écrit `data-orientation`).
- **Dossiers React par feature** : `components/`, `hooks/`, `utils/`, fichiers en kebab-case.
- **Un composant exporté par fichier**, composants en fonctions, pas de classe React.
- **Nommage** : `handleX` pour un gestionnaire d'évènement, `isX` / `hasX` / `canX` pour un booléen, `useX` pour un hook, interfaces plutôt que types pour les props.
- **react-hook-form + zod** pour les formulaires.
- **i18n, aucun texte en dur** : react-i18next, sur l'instance i18next du client commun (`apps/client/code/Core/I18n`).
- **Composer les écrans** : le cadre (fond, panneau, titre) est écrit une fois, un écran le compose.
- **Une frontière d'erreur** autour de l'interface.
- **Charge cognitive basse** : pas d'abstraction sans second usage réel, retours anticipés, un peu de duplication plutôt qu'une abstraction entre features sans rapport.

## Écarts retenus

Chaque écart vient d'une règle de Life qui passe avant, ou d'un outil du boilerplate qui n'a pas d'objet ici.

| Règle du boilerplate                             | Ce que fait `game-v2`                                                                                                                      | Pourquoi                                                                                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm`                                           | npm workspaces                                                                                                                             | l'outillage de Life ; un seul gestionnaire pour tout le dépôt                                                                        |
| ESLint du boilerplate, `pnpm lint` / `typecheck` | ESLint de Life + plugin maison (`scripts/eslint-life-plugin.mjs`), Prettier, vitest                                                        | les frontières de Life (features, paquets, Three, React) sont tenues par ce plugin                                                   |
| `features/<nom>/` en kebab-case                  | `code/<Feature>/` en PascalCase (`Map/`, `Cards/`…), avec `components/`, `hooks/`, `utils/` en kebab-case                                  | une feature porte le même nom dans `apps/client`, `apps/game` et `apps/game-v2` ; c'est ce nom que compare `life/feature-boundaries` |
| `features/common/`, dossier `app/`               | `code/Core/` et `code/App/`                                                                                                                | même raison : ce sont les features `Core` et `App` de Life                                                                           |
| Composants de `@boilerstone/ui`                  | primitives dans `code/ui/`                                                                                                                 | un seul paquet les utilise ; pas de paquet sans second usage                                                                         |
| Types et SDK de `@boilerstone/openapi-generator` | contrats de `apps/shared`                                                                                                                  | Life n'a pas d'API OpenAPI ; le serveur parle par Colyseus et par les contrats partagés                                              |
| react-router                                     | aucun routeur : `AppFlow` (`apps/client/code/App`) décide de l'écran                                                                       | l'écran dépend de l'état de la session (compte, lobby, partie), pas d'une URL ; v1 et v2 partagent ce pilote                         |
| tanstack-query                                   | aucun : les données arrivent par la réplication ECS et par `AppFlow`                                                                       | pas de requêtes à mettre en cache ; un seul chemin pour l'état du jeu                                                                |
| `Page`, `PageHeader`, `AppLayout`, `Pagination`  | un cadre d'écran propre au jeu                                                                                                             | ces blocs sont ceux d'un site ; le principe (composer, ne pas recopier) est gardé                                                    |
| `@boilerstone/i18n`                              | i18next du client commun + react-i18next                                                                                                   | les clés sont produites par le code commun, que v1 traduit aussi                                                                     |
| « avoid classes », programmation fonctionnelle   | des classes pour les systèmes ECS, les ressources et les renderers Three ; des fonctions pour React                                        | `docs/ECS` : un système est une classe avec `run` ; la règle du boilerplate reste vraie pour les composants                          |
| Anglais pour le code et la doc                   | identifiants en anglais, commentaires et docs en français                                                                                  | c'est la langue de `docs/` et de tout le code de Life                                                                                |
| Doc dans `apps/documentation` (site Starlight)   | ce dossier `doc/`, et un `README.md` par feature                                                                                           | la doc de Life vit à côté du code                                                                                                    |
| Envoi des erreurs à un service externe (Sentry)  | la frontière d'erreur écrit dans la console                                                                                                | Life n'a pas de service de suivi d'erreurs                                                                                           |
| Tests de routes de bout en bout                  | tests unitaires des utilitaires et des renderers ; une partie entière, affichage 3D compris, tourne sans carte graphique dans `apps/tests` | pas de routes ; `docs/ECS` demande un client testable sans affichage                                                                 |

## Règles propres à `game-v2`

Elles ne viennent ni du boilerplate ni de v1 ; le plugin ESLint les vérifie.

- **React ne lit jamais le monde ECS.** Un `*Render.system.ts` (phase `Render`) calcule un modèle de vue et le publie dans un magasin tenu par un `*View.resource.ts` ; un composant le lit par `useViewStore` et renvoie ses intentions dans les files d'évènements de la feature.
- **Un système n'importe jamais React** (`life/react-only-in-components`) : React reste dans les `.tsx`, les dossiers `hooks/` et `ui/`.
- **Three reste dans l'affichage** (`life/three-only-in-views`) : `Rendering/`, `view.ts`, `*View.resource.ts`, `*Render.system.ts`, `Core/Infrastructure/`. Jamais dans un `.tsx`.
- **La scène 3D n'est pas en React** (pas de React Three Fiber) : elle est écrite par des systèmes, comme la scène Pixi de v1, et la frame reste `GameClient.frame()`.
