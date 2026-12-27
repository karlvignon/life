# Player (affichage 3D)

Qui tient la souris, et sa stamina. L'état est celui de
`apps/client/code/Player` ; ce dossier le montre et renvoie le joueur que
l'interface demande.

| Quoi                | Où                               | D'après                                         |
| ------------------- | -------------------------------- | ----------------------------------------------- |
| sélecteur de joueur | `components/player-selector.tsx` | `PlayerUi.options`, `PlayerUi.selectedPlayerId` |
| jauge de stamina    | `components/stamina-gauge.tsx`   | `PlayerUi.stamina`                              |

- **Un seul système**, `player.hud-render` (phase `Render`) : il publie le
  joueur actif et sa stamina, quand ils changent.
- **Les options du sélecteur** sont celles du client commun
  (`playerSelectionOptions`) : les joueurs que ce client peut incarner. Avec
  un seul joueur, le sélecteur ne fait que dire qui il est.
- **La jauge glisse par le CSS** vers la stamina reçue ; au changement de
  joueur elle est remontée, pour ne pas glisser depuis celle du précédent.
- **Le composant n'émet qu'une intention**, `player:select` ;
  `player.selection` décide.
