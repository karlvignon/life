# Plants (affichage 3D)

Le dessin des icônes que les comportements des plantes demandent. Le contenu
nomme une icône par ce qu'elle représente et lui donne une couleur
(`BehaviorDisplay`, `apps/shared/content/behaviorDisplay.ts`), sans connaître
de bibliothèque d'icônes ; `components/behavior-icon.tsx` relie chaque nom à
une icône de Lucide (`BEHAVIOR_ICONS`). C'est le seul endroit qui le fait.

La feature n'a ni système ni ressource. `view.ts` rend :

| Export                     | Usage                                                                             |
| -------------------------- | --------------------------------------------------------------------------------- |
| `BehaviorIcon`             | la pastille d'un comportement, en HTML : créateur de carte, légende d'une carte   |
| `BehaviorIconRow`          | les pastilles d'une case, dans un `<svg>` : motif d'une carte, grille du créateur |
| `renderBehaviorIconMarkup` | le SVG de chaque icône en texte, que `main.tsx` remet à la scène de Map           |

## Ajouter une icône

1. Son nom dans `BEHAVIOR_ICON_IDS` (`apps/shared/content/behaviorDisplay.ts`).
2. Son icône de Lucide dans `BEHAVIOR_ICONS` : le compilateur la réclame.
3. Le `display` du comportement qui la montre. Celui d'un pouvoir de carte est
   dans `POWER_DISPLAYS` (`apps/shared/content/cards/CardPower.ts`).
