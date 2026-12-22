# DevTools

Panneau de debug : mesures de frame et réglages de la partie en cours. La
feature n'a pas de simulation ; tout vient de `view.ts`, enregistré seulement
si `devOptions.display.devUi` est activé.

## Ce que la feature possède

| État                         | Rôle                                  | Écrivain                                   |
| ---------------------------- | ------------------------------------- | ------------------------------------------ |
| `DevSettingsResource` (Core) | drapeaux d'affichage de debug         | `dev-tools.ui-input`                       |
| `DevUIMetricsResource`       | FPS et temps de rendu lissés          | `dev-tools.ui-extraction`                  |
| `DevUIViewDataResource`      | ce que le panneau affiche cette frame | `dev-tools.ui-extraction`                  |
| `DevUIViewResource`          | poignées Pixi du panneau              | `dev-tools.ui-render`                      |
| `DevUiEvents`                | intentions des widgets                | le panneau ; lues par `dev-tools.ui-input` |

`DevSettingsResource` est déclarée dans `Core/Contracts/DevSettings.contract.ts` :
Map la lit sans dépendre de DevTools, et sans DevTools elle garde sa valeur de
lancement.

## Une seule source par réglage

Le panneau ne garde aucune copie d'un réglage. Chaque case et chaque curseur
se dessine depuis l'état de son propriétaire (`Utilities/DevUIViewData.ts`),
et un clic n'est qu'une demande :

| Réglage               | Propriétaire | Le panneau lit            | Le panneau demande par                    |
| --------------------- | ------------ | ------------------------- | ----------------------------------------- |
| vitesse de simulation | Core         | `SimulationSpeedResource` | `SimulationControlEvents`                 |
| override météo        | Weather      | `WeatherOverrideResource` | `WeatherUiEvents`                         |
| cartes sans stamina   | Cards        | `CardRulesResource`       | commande `set-rules`                      |
| drapeaux d'affichage  | DevTools     | `DevSettingsResource`     | écriture directe (il en est propriétaire) |

Conséquences : un réglage activé au lancement s'affiche coché ; si le
propriétaire refuse une demande, la case ne bouge pas.

Tant que l'override météo est coupé, ses curseurs suivent la météo du moment :
l'activer part du temps qu'il fait.

## Systèmes et ordre

| Système                   | Phase            | Rôle                                                 |
| ------------------------- | ---------------- | ---------------------------------------------------- |
| `dev-tools.ui-input`      | Input            | traduit les intentions du panneau en demandes        |
| `dev-tools.ui-extraction` | RenderExtraction | lisse les mesures, dérive la vue immuable            |
| `dev-tools.ui-render`     | Render           | dessine la vue ; ne lit ni n'écrit aucun état de jeu |

Les demandes partent en phase Input et leurs propriétaires les appliquent en
PreSimulation : la vue extraite dans la même frame montre déjà le résultat.

## Changements structurels

Aucun.

## Dépendances

Core, Cards, Weather (par leurs `main`). Aucune feature ne dépend de DevTools.
