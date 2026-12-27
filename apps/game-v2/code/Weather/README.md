# Weather (affichage 3D)

Le panneau de la météo du cycle courant : le vent et la température, tels
que le serveur les envoie (`WeatherSnapshotResource`).

- **Un seul système**, `weather.panel-render` (phase `Render`) : il publie le
  snapshot dans `WeatherUi.weather`. La réplication ne remplace le snapshot
  que s'il change : le publier tel quel ne réveille l'interface qu'alors.
- `components/weather-panel.tsx` le dessine ; il n'émet rien. Le réglage de la
  météo est un outil de dev (`DevTools`).
