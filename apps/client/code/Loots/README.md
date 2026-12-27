# Loots

Ce qui se gagne sur la carte, vu du client : les pickups que le serveur y pose. Le pendant de `engine/loots/`.

Un pickup est sur une case vide et n'est à personne. Il dit son type, jamais ce qu'il donnera : le loot se tire au ramassage, dans le LootPool de qui le ramasse, parmi ceux de la famille la plus présente dans les cellules qui le ramassent. Aucune règle ne tourne ici.

| Quoi                       | Où                                                                      |
| -------------------------- | ----------------------------------------------------------------------- |
| Pickups reçus du serveur   | `PickupsResource`, refaits par `restorePickups` et `applyPickupChanges` |
| Pickups à dessiner         | `PickupsExtractionResource`, écrit par `loots.pickups-extraction`       |
| Carte gagnée               | fait `card:looted` de Cards : la carte est déjà dans la main reçue      |
| Pickup de la case survolée | `pickup` de l'infobulle de Map                                          |

Types de pickup, nombre au lancement, rythme de réapparition et chances de chaque capacité : `apps/shared/content/loots.ts`. Les LootPools ne sont pas envoyés aux clients.

Le client Three.js dessine les pickups (`apps/game-v2/code/Loots`) ; le client Pixi ne les dessine pas.
