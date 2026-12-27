# Objectives (affichage 3D)

Le tableau des scores et le bandeau de fin de partie. Les points et le
gagnant viennent du serveur (`ObjectivesResource`) ; les modèles de vue sont
ceux du client commun (`presentScoreboard`, `presentMatchBanner`).

| Quoi               | Où                            | D'après                   |
| ------------------ | ----------------------------- | ------------------------- |
| tableau des scores | `components/scoreboard.tsx`   | `ObjectivesUi.scoreboard` |
| bandeau de fin     | `components/match-banner.tsx` | `ObjectivesUi.banner`     |

- **Un seul système**, `objectives.hud-render` (phase `Render`) : il calcule
  les deux modèles à chaque frame ; leurs magasins ne réveillent l'interface
  que si les points, l'objectif ou le gagnant changent.
- **Une partie sans objectif** n'a pas de tableau des scores.
- **Le bandeau est vu par le joueur actif** : la victoire de son équipe est la
  défaite des autres. Il ne prend pas le pointeur : la carte reste
  parcourable dessous.
