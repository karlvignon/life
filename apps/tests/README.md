# @life/tests

Le seul paquet qui importe à la fois le client (`apps/client`, et ses
affichages `apps/game` et `apps/game-v2`) et `apps/server` : les tests qui ont besoin des deux
côtés.

| Fichier                             | Rôle                                                                                                                                          |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `LocalSession.ts`                   | une `GameSession` dont le moteur tourne dans le processus du test : le Schema est projeté et lu comme en ligne, sans réseau ni compte         |
| `App/WholeGame.integration.test.ts` | le jeu entier, client et moteur, piloté par les entrées du joueur                                                                             |
| `App/GameV2.integration.test.ts`    | la même partie vue par le client 3D : son affichage monté sur une scène sans carte graphique, visée par rayon, caméra, modèles de vue publiés |
| `App/FrameContract.test.ts`         | l'ordre des systèmes du client, et qui écrit quoi (`App/serviceCoverage.ts`)                                                                  |
| `App/HeadlessClient.test.ts`        | le client tourne sans Pixi, ni Three.js, ni React                                                                                             |
| `Net/LocalGame.test.ts`             | la réplique du client égale l'état du moteur, pas après pas                                                                                   |
| `DevTools/`                         | les réglages du panneau dev partent en commandes                                                                                              |
| `Lobby/OnlineGame.test.ts`          | le vrai chemin : serveur lancé sur un port libre, matchmaker Colyseus, clients sans écran                                                     |
| `Account/`, `Deck/`                 | le même serveur, pour l'inscription, la connexion, la collection et le deck                                                                   |

Un test qui ne lit qu'un côté vit à côté de son sujet, dans `apps/server` ou
`apps/game`. `npm test`, à la racine, les lance tous.
