# DevTools

Panneau de debug : mesures de frame et réglages de la partie en cours. La
feature est purement cliente et n'a aucune règle de jeu ; tout vient de
`view.ts`, enregistré seulement si `devOptions.display.devUi` est activé.

## Portes

| Fichier   | Porte                                        |
| --------- | -------------------------------------------- |
| `main.ts` | aucun enregistrement, un type (`DevOptions`) |
| `view.ts` | `registerDevTools(runtime)`                  |

Dans ce document, un chemin relatif part de ce dossier ; les autres sont
donnés depuis la racine du dépôt.

L'affichage Pixi de la feature est dans `apps/game/code/DevTools/` : `view.ts`,
`Rendering/`, les `*Render.system.ts` et les `*View.resource.ts` cités ici se
lisent depuis ce dossier-là. Tout le reste tourne sans affichage, et sert tel
quel à l'affichage React de `apps/game-v2/code/DevTools/`
(`registerDevToolsView`, système `dev-tools.panel-render`), qui a son propre
README.

## Ce que la feature possède

| État                         | Rôle                                           | Écrivain                                   |
| ---------------------------- | ---------------------------------------------- | ------------------------------------------ |
| `DevSettingsResource` (Core) | drapeaux d'affichage de debug                  | `dev-tools.ui-input`                       |
| `DevUIPanelStateResource`    | panneaux ouverts ou repliés, capacité à donner | `dev-tools.ui-input`                       |
| `DevUIMetricsResource`       | FPS et temps de rendu lissés                   | `dev-tools.ui-extraction`                  |
| `DevUIViewDataResource`      | ce que le panneau affiche cette frame          | `dev-tools.ui-extraction`                  |
| `DevUIViewResource`          | poignées Pixi du panneau                       | `dev-tools.ui-render`                      |
| `DevUiEvents`                | intentions des widgets                         | le panneau ; lues par `dev-tools.ui-input` |

Tout cet état est local au client : rien n'en est répliqué, et l'autorité
n'en a aucun.

La vue extraite (`DevUIViewData`) ne porte que des valeurs et des bascules,
aucun texte : les libellés du panneau, et les valeurs écrites avec leur unité
(« 1.0 gen/s », « 14.0 °C »), sont les phrases de l'espace `devTools`
(`apps/client/code/Core/I18n/locales/en/devTools.locales.en.json`), que chaque
affichage traduit.

`DevSettingsResource` est déclarée dans
`apps/client/code/Core/Contracts/DevSettings.contract.ts` (un contrat de
Core) : Map la lit sans dépendre de DevTools, et sans DevTools elle garde sa
valeur de lancement.

## Ouvrir et replier le panneau

Le panneau a un en-tête toujours visible ; un clic dessus le replie ou le
rouvre. Il est ouvert au lancement.

- Le clic émet `panel:toggle`. `dev-tools.ui-input` écrit
  `DevUIPanelStateResource` (`Resources/DevUIPanelState.resource.ts`), et la
  vue extraite le porte (`DevUIViewData.open`).
- Le glissement n'appartient qu'au rendu : `DevUIRenderer.sync(view, dtMs)`
  fait avancer le pliage vers l'état demandé, du temps écoulé depuis la frame
  précédente (`Rendering/PanelFold.ts`). `PANEL_FOLD_MS` est sa durée, seul
  réglage de l'animation ; le mouvement part et arrive en douceur
  (`foldAmount`), et un clic en cours de route repart d'où il en est.
- Replié, ou en train de l'être, le corps ne reçoit plus aucun clic : il ne
  reste que l'en-tête, et la carte dessous redevient cliquable.

## Une seule source par réglage

Le panneau ne garde aucune copie d'un réglage. Chaque case et chaque curseur
se dessine depuis l'état de son propriétaire (`Utilities/DevUIViewData.ts`),
et un clic n'est qu'une demande :

| Réglage                 | Propriétaire  | Le panneau lit            | Le panneau demande par                                  | Part en commande           |
| ----------------------- | ------------- | ------------------------- | ------------------------------------------------------- | -------------------------- |
| vitesse de simulation   | Core          | `SimulationSpeedResource` | `SimulationControlEvents`                               | `set-speed`                |
| override météo          | Weather       | `WeatherOverrideResource` | `WeatherUiEvents`                                       | `weather-override`         |
| cartes sans stamina     | Cards         | `CardRulesResource`       | `CardCommandQueueResource` (`set-rules`)                | `set-rules`                |
| drapeaux d'affichage    | DevTools      | `DevSettingsResource`     | écriture directe (il en est propriétaire)               | —                          |
| cartes behavior en main | Cards         | `CardCatalogResource`     | `CardCommandQueueResource` (`give-card`, `remove-card`) | `give-card`, `remove-card` |
| capacité à donner       | DevTools      | `DevUIPanelStateResource` | écriture directe (il en est propriétaire)               | —                          |
| panneaux ouverts        | DevTools      | `DevUIPanelStateResource` | écriture directe (il en est propriétaire)               | —                          |
| quitter la partie       | l'application | —                         | `SessionRequestsResource.leave`                         | —                          |

Les quatre premiers appartiennent à l'autorité. Le panneau les lit
dans l'état répliqué ; sa demande est ramassée par `net.command-uplink`
(`apps/client/code/Net/Systems/CommandUplink.system.ts`) et envoyée au serveur.
Ce sont des commandes de réglage : le serveur ne les accepte qu'en
développement (`LIFE_DEV`), sinon il les refuse (`NOT_ALLOWED`).

Conséquences : un réglage activé au lancement s'affiche coché ; si le
propriétaire refuse une demande, la case ne bouge pas ; une demande acceptée
ne se voit qu'une fois revenue dans une trame.

Tant que l'override météo est coupé, ses curseurs suivent la météo du moment :
l'activer part du temps qu'il fait.

## Donner une carte behavior

La vue porte aussi `behaviors` : une ligne par carte behavior du catalogue de
la partie, avec son pouvoir (icône, couleur) et ses familles
(`presentBehaviorCards`, dans `apps/client/code/Cards/Utilities/`). Un pouvoir
ajouté au jeu y apparaît tout seul.

- `behaviors:capacity` choisit la capacité des prochaines cartes, entre 1 et
  `MAXIMUM_CARD_CAPACITY` (`DevUIPanelStateResource.behaviorCapacity`).
- `behavior:give` demande la carte pour le joueur actif. Chaque demande lui
  donne un exemplaire de plus, sans toucher à son LootPool.
- `behavior:remove` retire de sa main une carte behavior, d'où qu'elle vienne.

Seul l'affichage React montre cette liste, dans un second panneau. Il se
replie à part : `behaviors:toggle`, `DevUIPanelStateResource.behaviorsOpen`.

## Quitter la partie

Le bouton « Leave game » (phrase `devTools:leaveGame`) émet `game:leave`. `dev-tools.ui-input` pose alors
`SessionRequestsResource.leave`
(`apps/client/code/Core/Runtime/ClientResources.ts`) : ce n'est pas une demande
faite à la partie mais à l'application, qui la lit après la frame
(`GameClient.leaveRequested`, `apps/client/code/App/GameClient.ts`) et rend la
main à l'écran des lobbies.

## Systèmes et ordre

| Système                   | Phase            | Rôle                                                       |
| ------------------------- | ---------------- | ---------------------------------------------------------- |
| `dev-tools.ui-input`      | Input            | traduit les intentions du panneau en demandes              |
| `dev-tools.ui-extraction` | RenderExtraction | lisse les mesures, dérive la vue immuable                  |
| `dev-tools.ui-render`     | Render           | dessine la vue, fait glisser le pliage ; aucun état de jeu |

Les trois tournent chez le client seulement. Les demandes partent en phase
Input ; `net.command-uplink` les met en partance en PreSimulation, l'autorité
les applique dans son pas suivant, et la vue extraite montre le résultat à
la frame où la trame arrive.

## Changements structurels

Aucun.

## Dépendances

Core (parts partagée et cliente), Cards et Weather (parts partagées, par
leurs `main`). Aucune feature ne dépend de DevTools.
