# Loots

Les pickups de la carte, en volume.

| Ce qui est montré                                                  | Où                              |
| ------------------------------------------------------------------ | ------------------------------- |
| Un pickup : une sphère qui luit et flotte au-dessus de sa case     | `Rendering/Pickups.renderer.ts` |
| Un pickup à encercler : la même, bleue, avec un anneau sur sa case | `Rendering/Pickups.renderer.ts` |

`PickupsRenderSystem` relit les pickups extraits (`apps/client/code/Loots`) quand ils changent, et avance le flottement à chaque frame.

Le reste d'un loot est montré ailleurs : la carte gagnée et l'annonce de son gain par Cards, le type du pickup survolé par l'infobulle de Map.
