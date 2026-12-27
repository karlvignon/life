---
title: Architecture serveur d'une fonctionnalité
scope: serveur de jeu uniquement (pas le client)
stack: Node.js, TypeScript, Colyseus 0.18, @colyseus/schema 5, zod 4, Postgres
game: jeu de plateau en temps réel, 2 joueurs, cartes qui posent des monstres
reference_feature: playCard
status: convention cible ; en cas d'écart avec le code existant, signaler l'écart avant de modifier
---

# Architecture serveur d'une fonctionnalité

## 1. Principes

- Le serveur est autoritaire. Le client envoie une intention, jamais un résultat.
- Une partie = une instance de `MatchRoom` = une instance de `GameEngine`.
- Le moteur (`src/engine`) est du TypeScript pur. Il ignore Colyseus, le réseau et la base de données.
- L'état du moteur est la source de vérité. Le schema Colyseus en est une projection destinée aux clients.
- Le projet est en ESM : `"type": "module"` dans `package.json`, `"moduleResolution": "bundler"` dans `tsconfig.json`. Mélanger ESM et CommonJS charge Colyseus en double et provoque de fausses erreurs « already full ».
- Une fonctionnalité n'a pas de dossier unique : elle est répartie par couche. La section 4 indique où va chaque partie.

## 2. Glossaire

| Terme | Définition |
|---|---|
| `Account` | Utilisateur persistant : profil, decks, classement. Vit dans `services/account`. |
| `Player` | Participant d'une partie : mana, main, pioche. Vit dans `engine/player`. |
| `playerId` | Identifiant du joueur dans le moteur. Égal à l'`accountId`. |
| `sessionId` | Identifiant de connexion Colyseus. Ne sort jamais de `rooms/`. |
| `defId` | Identifiant d'une définition de carte dans `content/`. Exemple : `goblin`. |
| `cardId` | Identifiant d'un exemplaire de carte dans une partie. Deux gobelins ont le même `defId` et deux `cardId`. |
| Commande | Intention validée en format, mise en file, exécutée au tick suivant. |
| Système | Logique exécutée à chaque tick, sans action du joueur. |
| Événement | Fait ponctuel envoyé au client, non conservé dans l'état. |

## 3. Arborescence

```text
src/
  app.config.ts                      # defineServer, déclaration des rooms
  contracts/                         # CONTRATS réseau, partageables avec le client
    messages/playCard.message.ts     # client -> serveur : schéma zod + type
    events.ts                        # serveur -> client : événements ponctuels
    errors.ts                        # codes d'erreur métier
  schema/                            # CONTRAT d'état : ce que les clients voient
    MatchSchema.ts
  content/                           # données de jeu statiques
    cards.ts
  engine/                            # règles pures
    engine.ts                        # GameEngine.step(dt, commands)
    types.ts                         # MatchState, Command, CommandResult
    player/                          # domaine : état et règles du joueur
      player.ts
      mana.ts
      hand.ts
    board/                           # domaine : état et règles du plateau
      board.ts
    commands/                        # une action de joueur par fichier
      playCard.ts
      playCard.test.ts
    systems/                         # une logique de tick par fichier
      mana.system.ts
  rooms/                             # adaptateur Colyseus
    MatchRoom.ts
    sync/match.sync.ts               # projection moteur -> schema
  services/                          # accès externe : auth, Postgres
    account/
      auth.service.ts
      deck.service.ts
```

## 4. Où placer le code

Prendre la première ligne qui correspond.

| Le code à écrire… | Emplacement |
|---|---|
| décrit ce que le client envoie | `contracts/messages/<action>.message.ts` |
| décrit un fait ponctuel envoyé au client | `contracts/events.ts` |
| décrit un motif de refus | `contracts/errors.ts` |
| décrit une donnée durable affichée par le client | `schema/` et `rooms/sync/` |
| est une statistique de carte ou de monstre | `content/` |
| exécute une action déclenchée par un joueur | `engine/commands/<action>.ts` |
| s'exécute à chaque tick | `engine/systems/<nom>.system.ts` |
| est une règle réutilisable sur le joueur ou le plateau | `engine/<domaine>/` |
| gère connexion, déconnexion ou mise en file | `rooms/MatchRoom.ts` |
| lit ou écrit une donnée qui survit à la partie | `services/<domaine>/` |

## 5. Contrats

Il existe quatre contrats. Toute modification peut casser le client.

| Contrat | Fichier | Sens | Validation |
|---|---|---|---|
| Messages | `contracts/messages/*.message.ts` | client -> serveur | zod, à l'exécution |
| Événements | `contracts/events.ts` | serveur -> client | types TypeScript |
| Erreurs | `contracts/errors.ts` | serveur -> client | types TypeScript |
| État | `schema/*.ts` | serveur -> client | `@colyseus/schema` |

État ou événement :

- La donnée doit être connue d'un joueur qui se reconnecte : **état**.
- La donnée est un effet ponctuel (refus, dégât affiché, son) : **événement**.

Deux niveaux de refus :

- Format invalide : `validate()` rejette le message et Colyseus déconnecte le client (code 4002). Réservé aux clients défectueux ou malveillants.
- Règle métier non respectée : la commande renvoie un `ErrorCode`, transmis par l'événement `commandRejected`. Le client reste connecté.

## 6. Dépendances autorisées

| Dossier | Peut importer | Ne doit jamais importer |
|---|---|---|
| `contracts/` | `zod` | tout autre dossier de `src/` |
| `content/` | `zod` | tout autre dossier de `src/` |
| `engine/` | `content/`, types de `contracts/` | `colyseus`, `schema/`, `rooms/`, `services/` |
| `schema/` | `@colyseus/schema` | tout dossier de `src/` |
| `services/` | base de données, SDK externes | `engine/`, `rooms/`, `schema/` |
| `rooms/` | tous les dossiers ci-dessus | |

## 7. Flux de `playCard`

1. Le client envoie `playCard { commandId, cardId, x, y }`.
2. `MatchRoom` valide le format avec `PlayCardDto`.
3. `MatchRoom` ajoute la commande à la file avec le `playerId` issu de l'authentification.
4. Au tick suivant, `GameEngine.step()` exécute les systèmes, puis les commandes dans l'ordre d'arrivée.
5. `playCard()` vérifie toutes les règles, puis modifie l'état. En cas de refus, rien n'est modifié.
6. `syncMatch()` reporte l'état du moteur dans le schema. Colyseus envoie les différences.
7. `MatchRoom` envoie les événements renvoyés par le moteur.

## 8. Code de référence

La première ligne de chaque bloc donne le chemin du fichier.

### 8.1 Contrats

```ts
// src/contracts/messages/playCard.message.ts
import { z } from "zod";

export const PlayCardDto = z.object({
  commandId: z.string().min(1).max(64), // choisi par le client, renvoyé en cas de refus
  cardId: z.string().min(1).max(64),
  x: z.number().int(),
  y: z.number().int(),
});
export type PlayCardDto = z.infer<typeof PlayCardDto>;
```

```ts
// src/contracts/errors.ts
export type ErrorCode =
  | "PLAYER_NOT_FOUND"
  | "CARD_NOT_IN_HAND"
  | "NOT_ENOUGH_MANA"
  | "CELL_OUT_OF_BOUNDS"
  | "CELL_OCCUPIED";
```

```ts
// src/contracts/events.ts
import type { ErrorCode } from "./errors";

export interface ServerEvents {
  commandRejected: { commandId: string; code: ErrorCode };
}
```

### 8.2 Contrat d'état

`hand` est privé : seul un client dont la `StateView` contient ce `Player` le reçoit. La pioche n'est pas dans le schema.

```ts
// src/schema/MatchSchema.ts
import { schema, t, type SchemaType } from "@colyseus/schema";

export const CardSchema = schema({ id: t.string(), defId: t.string() }, "Card");

export const PlayerSchema = schema({
  mana: t.number(),
  handCount: t.number(),
  hand: t.array(CardSchema).view(),
}, "Player");

export const MonsterSchema = schema({
  ownerId: t.string(),
  defId: t.string(),
  x: t.number(),
  y: t.number(),
  hp: t.number(),
}, "Monster");

export const MatchSchema = schema({
  players: t.map(PlayerSchema),
  monsters: t.map(MonsterSchema),
}, "Match");
export type MatchSchema = SchemaType<typeof MatchSchema>;
```

### 8.3 Contenu

```ts
// src/content/cards.ts
import { z } from "zod";

const CardDef = z.object({
  cost: z.number().int().nonnegative(),
  hp: z.number().int().positive(),
});
export type CardDef = z.infer<typeof CardDef>;

export const CARDS: Record<string, CardDef> = z.record(z.string(), CardDef).parse({
  goblin: { cost: 2, hp: 30 },
  golem: { cost: 6, hp: 200 },
});

export function getCardDef(defId: string): CardDef {
  const def = CARDS[defId];
  if (!def) throw new Error(`Carte inconnue : ${defId}`);
  return def;
}
```

### 8.4 Moteur : types et domaines

```ts
// src/engine/types.ts
import type { ErrorCode } from "../contracts/errors";
import type { PlayCardDto } from "../contracts/messages/playCard.message";
import type { BoardState } from "./board/board";
import type { PlayerState } from "./player/player";

export interface MatchState {
  players: Map<string, PlayerState>;
  board: BoardState;
}

// Ajouter ici une variante par nouvelle action.
export type Command = { type: "playCard"; playerId: string } & PlayCardDto;

export type CommandResult = { ok: true } | { ok: false; code: ErrorCode };

export interface Rejection {
  playerId: string;
  commandId: string;
  code: ErrorCode;
}
```

```ts
// src/engine/player/player.ts
import { drawCard } from "./hand";

export interface CardInstance { id: string; defId: string }

export interface PlayerState {
  id: string;
  mana: number;
  hand: CardInstance[];
  drawPile: CardInstance[]; // secret : ne jamais projeter dans le schema
}

export const START_MANA = 5;
export const HAND_SIZE = 4;

// `deck` est déjà mélangé par l'appelant.
export function createPlayer(id: string, deck: string[]): PlayerState {
  const player: PlayerState = {
    id,
    mana: START_MANA,
    hand: [],
    drawPile: deck.map((defId, i) => ({ id: `${id}:${i}`, defId })),
  };
  for (let i = 0; i < HAND_SIZE; i++) drawCard(player);
  return player;
}
```

```ts
// src/engine/player/hand.ts
import type { CardInstance, PlayerState } from "./player";

export function findInHand(player: PlayerState, cardId: string): CardInstance | undefined {
  return player.hand.find((card) => card.id === cardId);
}

export function removeFromHand(player: PlayerState, cardId: string): void {
  player.hand = player.hand.filter((card) => card.id !== cardId);
}

export function drawCard(player: PlayerState): void {
  const card = player.drawPile.shift();
  if (card) player.hand.push(card);
}
```

```ts
// src/engine/player/mana.ts
import type { PlayerState } from "./player";

export const MAX_MANA = 10;
export const MANA_PER_SECOND = 1;

export function canAfford(player: PlayerState, cost: number): boolean {
  return player.mana >= cost;
}

export function spendMana(player: PlayerState, cost: number): void {
  player.mana -= cost;
}

export function regenMana(player: PlayerState, dtMs: number): void {
  player.mana = Math.min(MAX_MANA, player.mana + (MANA_PER_SECOND * dtMs) / 1000);
}
```

```ts
// src/engine/board/board.ts
export interface MonsterState {
  id: string;
  ownerId: string;
  defId: string;
  x: number;
  y: number;
  hp: number;
}

export interface BoardState {
  width: number;
  height: number;
  nextMonsterId: number;
  monsters: Map<string, MonsterState>;
}

export function createBoard(width = 8, height = 8): BoardState {
  return { width, height, nextMonsterId: 1, monsters: new Map() };
}

export function isInside(board: BoardState, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < board.width && y < board.height;
}

export function isOccupied(board: BoardState, x: number, y: number): boolean {
  return [...board.monsters.values()].some((m) => m.x === x && m.y === y);
}

export function spawnMonster(board: BoardState, monster: Omit<MonsterState, "id">): void {
  const id = `m${board.nextMonsterId++}`;
  board.monsters.set(id, { id, ...monster });
}
```

### 8.5 Moteur : commande, système, boucle

```ts
// src/engine/commands/playCard.ts
import { getCardDef } from "../../content/cards";
import { isInside, isOccupied, spawnMonster } from "../board/board";
import { drawCard, findInHand, removeFromHand } from "../player/hand";
import { canAfford, spendMana } from "../player/mana";
import type { Command, CommandResult, MatchState } from "../types";

type PlayCardCommand = Extract<Command, { type: "playCard" }>;

export function playCard(state: MatchState, cmd: PlayCardCommand): CommandResult {
  // 1. Vérifications : aucune modification de l'état ici.
  const player = state.players.get(cmd.playerId);
  if (!player) return { ok: false, code: "PLAYER_NOT_FOUND" };
  const card = findInHand(player, cmd.cardId);
  if (!card) return { ok: false, code: "CARD_NOT_IN_HAND" };
  const def = getCardDef(card.defId);
  if (!canAfford(player, def.cost)) return { ok: false, code: "NOT_ENOUGH_MANA" };
  if (!isInside(state.board, cmd.x, cmd.y)) return { ok: false, code: "CELL_OUT_OF_BOUNDS" };
  if (isOccupied(state.board, cmd.x, cmd.y)) return { ok: false, code: "CELL_OCCUPIED" };

  // 2. Modifications : ne peuvent plus échouer.
  spendMana(player, def.cost);
  removeFromHand(player, card.id);
  drawCard(player);
  spawnMonster(state.board, {
    ownerId: player.id, defId: card.defId, x: cmd.x, y: cmd.y, hp: def.hp,
  });
  return { ok: true };
}
```

```ts
// src/engine/systems/mana.system.ts
import { regenMana } from "../player/mana";
import type { MatchState } from "../types";

export function manaSystem(state: MatchState, dtMs: number): void {
  for (const player of state.players.values()) regenMana(player, dtMs);
}
```

```ts
// src/engine/engine.ts
import { createBoard } from "./board/board";
import { playCard } from "./commands/playCard";
import { createPlayer } from "./player/player";
import { manaSystem } from "./systems/mana.system";
import type { Command, CommandResult, MatchState, Rejection } from "./types";

export class GameEngine {
  readonly state: MatchState = { players: new Map(), board: createBoard() };

  addPlayer(playerId: string, shuffledDeck: string[]): void {
    if (this.state.players.has(playerId)) return;
    this.state.players.set(playerId, createPlayer(playerId, shuffledDeck));
  }

  step(dtMs: number, commands: Command[]): Rejection[] {
    manaSystem(this.state, dtMs);

    const rejections: Rejection[] = [];
    for (const cmd of commands) {
      const result = this.execute(cmd);
      if (!result.ok) {
        rejections.push({ playerId: cmd.playerId, commandId: cmd.commandId, code: result.code });
      }
    }
    return rejections;
  }

  private execute(cmd: Command): CommandResult {
    switch (cmd.type) {
      case "playCard": return playCard(this.state, cmd);
    }
  }
}
```

### 8.6 Test de la commande

```ts
// src/engine/commands/playCard.test.ts
import { expect, test } from "vitest";
import { GameEngine } from "../engine";

function setup() {
  const engine = new GameEngine();
  engine.addPlayer("p1", ["goblin", "golem", "goblin", "goblin", "goblin"]);
  return { engine, player: engine.state.players.get("p1")! };
}
const cmd = { type: "playCard", playerId: "p1", commandId: "c1", x: 2, y: 3 } as const;

test("pose un monstre, dépense le mana et repioche", () => {
  const { engine, player } = setup();
  expect(engine.step(0, [{ ...cmd, cardId: "p1:0" }])).toEqual([]);
  expect(player.mana).toBe(3);
  expect(player.hand.map((c) => c.id)).toEqual(["p1:1", "p1:2", "p1:3", "p1:4"]);
  expect([...engine.state.board.monsters.values()]).toMatchObject([{ defId: "goblin", x: 2, y: 3 }]);
});

test.each([
  ["CARD_NOT_IN_HAND", { cardId: "inconnue" }],
  ["NOT_ENOUGH_MANA", { cardId: "p1:1" }],
  ["CELL_OUT_OF_BOUNDS", { cardId: "p1:0", x: 99 }],
])("refuse avec %s sans modifier l'état", (code, override) => {
  const { engine } = setup();
  const before = structuredClone(engine.state);
  expect(engine.step(0, [{ ...cmd, ...override }])).toMatchObject([{ commandId: "c1", code }]);
  expect(engine.state).toEqual(before);
});

test("refuse une case occupée", () => {
  const { engine } = setup();
  const rejections = engine.step(0, [
    { ...cmd, cardId: "p1:0" },
    { ...cmd, commandId: "c2", cardId: "p1:2" },
  ]);
  expect(rejections).toMatchObject([{ commandId: "c2", code: "CELL_OCCUPIED" }]);
});
```

### 8.7 Projection et room

```ts
// src/rooms/sync/match.sync.ts
import type { MatchState } from "../../engine/types";
import { CardSchema, MonsterSchema, PlayerSchema, type MatchSchema } from "../../schema/MatchSchema";

export function syncMatch(state: MatchState, target: MatchSchema): void {
  for (const [id, player] of state.players) {
    let view = target.players.get(id);
    if (!view) {
      view = new PlayerSchema();
      target.players.set(id, view);
    }
    view.mana = Math.floor(player.mana);
    view.handCount = player.hand.length;

    const inHand = new Set(player.hand.map((c) => c.id));
    for (let i = view.hand.length - 1; i >= 0; i--) {
      if (!inHand.has(view.hand[i]!.id)) view.hand.splice(i, 1);
    }
    const known = new Set([...view.hand].map((c) => c.id));
    for (const card of player.hand) {
      if (!known.has(card.id)) view.hand.push(new CardSchema().assign(card));
    }
  }

  for (const id of [...target.monsters.keys()]) {
    if (!state.board.monsters.has(id)) target.monsters.delete(id);
  }
  for (const [id, { ownerId, defId, x, y, hp }] of state.board.monsters) {
    let view = target.monsters.get(id);
    if (!view) {
      view = new MonsterSchema();
      target.monsters.set(id, view);
    }
    view.assign({ ownerId, defId, x, y, hp });
  }
}
```

```ts
// src/rooms/MatchRoom.ts
import { StateView } from "@colyseus/schema";
import { Room, validate, type Client } from "colyseus";
import type { ServerEvents } from "../contracts/events";
import { PlayCardDto } from "../contracts/messages/playCard.message";
import { GameEngine } from "../engine/engine";
import type { Command } from "../engine/types";
import { MatchSchema } from "../schema/MatchSchema";
import { verifyToken } from "../services/account/auth.service";
import { loadShuffledDeck } from "../services/account/deck.service";
import { syncMatch } from "./sync/match.sync";

const TICK_MS = 50;
const RECONNECTION_SECONDS = 30;

export class MatchRoom extends Room {
  maxClients = 2;
  state = new MatchSchema();
  private engine = new GameEngine();
  private queue: Command[] = [];

  messages = {
    playCard: validate(PlayCardDto, (client: Client, dto: PlayCardDto) => {
      this.queue.push({ type: "playCard", playerId: client.auth.accountId, ...dto });
    }),
  };

  static async onAuth(token: string) {
    return { accountId: await verifyToken(token) }; // lève une erreur si le jeton est invalide
  }

  onCreate() {
    this.setTimestep((dtMs) => this.tick(dtMs), TICK_MS);
  }

  async onJoin(client: Client) {
    const playerId: string = client.auth.accountId;
    this.engine.addPlayer(playerId, await loadShuffledDeck(playerId));
    syncMatch(this.engine.state, this.state);

    const player = this.state.players.get(playerId)!;
    client.view = new StateView();
    client.view.add(player);            // rend `hand` visible à son propriétaire
    client.view.subscribe(player.hand); // inclut les cartes piochées plus tard
  }

  onDrop(client: Client) {
    this.allowReconnection(client, RECONNECTION_SECONDS);
  }

  private tick(dtMs: number) {
    const rejections = this.engine.step(dtMs, this.queue.splice(0));
    syncMatch(this.engine.state, this.state);
    for (const { playerId, commandId, code } of rejections) {
      this.sendTo(playerId, "commandRejected", { commandId, code });
    }
  }

  private sendTo<K extends keyof ServerEvents>(playerId: string, type: K, payload: ServerEvents[K]) {
    this.clients.find((c) => c.auth.accountId === playerId)?.send(type, payload);
  }
}
```

### 8.8 Services attendus par la room

Signatures seulement, l'implémentation dépend du projet.

```text
src/services/account/auth.service.ts   verifyToken(token: string): Promise<string>            // accountId
src/services/account/deck.service.ts   loadShuffledDeck(accountId: string): Promise<string[]> // defId[] mélangés
```

## 9. Ajouter une fonctionnalité

### Action déclenchée par un joueur

1. Créer `contracts/messages/<action>.message.ts` avec `commandId`.
2. Ajouter les nouveaux refus dans `contracts/errors.ts`.
3. Ajouter une variante au type `Command` dans `engine/types.ts`.
4. Créer `engine/commands/<action>.ts` : vérifications, puis modifications.
5. Ajouter le `case` dans `GameEngine.execute()`.
6. Créer `engine/commands/<action>.test.ts` : un cas de succès, un cas par refus.
7. Ajouter le handler dans `MatchRoom.messages`.
8. Si le client doit voir une nouvelle donnée : modifier `schema/` et `rooms/sync/`.

### Logique automatique à chaque tick

1. Créer `engine/systems/<nom>.system.ts` et son test.
2. L'appeler dans `GameEngine.step()`. L'ordre des appels fait partie des règles du jeu.
3. Si le client doit voir une nouvelle donnée : modifier `schema/` et `rooms/sync/`.

### Nouvelle carte sans nouvelle règle

1. Ajouter une entrée dans `content/cards.ts`. Aucun autre fichier à modifier.

## 10. Conventions de nommage

| Élément | Convention | Exemple |
|---|---|---|
| Message, commande | verbe à l'infinitif, camelCase | `playCard` |
| Schéma zod de message | `<Action>Dto` | `PlayCardDto` |
| Événement | participe passé, camelCase | `commandRejected` |
| Code d'erreur | SCREAMING_SNAKE_CASE | `NOT_ENOUGH_MANA` |
| Système | `<nom>.system.ts`, fonction `<nom>System` | `manaSystem` |
| État du moteur | suffixe `State` | `PlayerState` |
| Classe Colyseus | suffixe `Schema` | `PlayerSchema` |

## 11. Règles impératives

- R1. Ne jamais modifier l'état du jeu dans un handler de message : mettre une commande en file.
- R2. Ne jamais modifier `schema/` ailleurs que dans `rooms/sync/`.
- R3. Ne jamais lire `playerId` dans un message client : utiliser `client.auth.accountId`.
- R4. Dans une commande, faire toutes les vérifications avant la première modification.
- R5. Ne jamais mettre la pioche ou une graine aléatoire dans `schema/`.
- R6. Toute donnée privée du schema porte `.view()`.
- R7. Aucun accès à la base de données pendant un tick.
- R8. Aucun `Date.now()`, `Math.random()` ou `setTimeout` dans `engine/` : le temps vient de `dtMs`, l'aléa est fourni par l'appelant.
- R9. Ne jamais utiliser `sessionId` dans `engine/`.

## 12. Hors périmètre

Non définis par ce document, à ne pas inventer : matchmaking, fin de partie et enregistrement du résultat, abandon après expiration de la reconnexion, limitation du débit de messages, déploiement multi-process.

## 13. Application à Life

Les sections 1 à 12 sont le gabarit. Celle-ci consigne ce que le jeu en fait, et chaque écart retenu. Plan de migration : décisions du 25 décembre 2026.

### Le jeu

Life n'est pas le jeu de monstres de l'exemple : des équipes posent des cellules par des cartes, les cellules naissent, grandissent et meurent d'un cycle à l'autre, sous une météo qui suit les saisons. Un joueur peut dessiner ses propres cartes. Il n'y a pas de pioche.

Une partie commence avec ses fixtures déjà posées, au hasard : un spawn par joueur, d'où il sème ses premières cellules, et des sacred-trees qui ne sont à personne. Un sacred-tree se capture en l'encerclant ; l'équipe qui en tient assez gagne, et la partie se fige.

### Écarts retenus

| Sujet | Gabarit | Life |
|---|---|---|
| Contrats, contenu et Schema | `contracts/`, `content/` et `schema/` dans `src/` du serveur | dans le paquet `apps/shared`, que le serveur et le client importent par `@/shared/…` (`apps/shared/contracts/`, `apps/shared/content/`, `apps/shared/schema/`). Les couches gardent leur nom et leurs dépendances (section 6) : dans ce document, `contracts/…`, `content/…` et `schema/…` se lisent depuis `apps/shared`, les autres depuis `apps/server/src` |
| Joueurs | 2 par partie | `teamCount` × `playersPerTeam`, réglés par le lobby |
| Domaines du moteur | `player/`, `board/` | aussi `clock/`, `season/`, `weather/`, `cards/`, `attributes/`, `plants/`, `fixtures/`, `capture/`, `loots/`, `objectives/` |
| Ordre du pas | systèmes, puis commandes | `clock`, `season`, `weather`, `stamina`, `modifierExpiration` ; commandes dans l'ordre d'arrivée ; `growth`, `evolution`, `weatherEffects`, `spore`, `pickup`, `lifecycle` ; `capture`, `score`, `victory` |
| Système d'un cycle | tourne à chaque tick | tourne à chaque pas et se garde lui-même : `if (!state.clock.cycleOpened) return;` |
| Résultat du pas | `{ rejections, events }` | plus `touchedCells`, `touchedSpores`, `touchedPickups` et `touchedModifiers` : ce que `syncMatch` doit recopier, vidé à chaque pas |
| Projection | `syncMatch(state, target)` relit tout | `syncMatch(state, target, changes)` ne relit que les cases, spores, pickups et modificateurs touchés par le pas ; sans `changes`, tout (lancement) |
| Cellule dans le Schema | un Schema par entité, champs détaillés | forme compacte (mesure du lot 0 : moitié moins chère) : clé = index de case, `sequence` au lieu de `lifeId`, `owner` = rang du joueur, comportements en une chaîne (`encodeBehaviorInstances`). Attributs en `number` : entiers exacts, valeurs à virgule à 10⁻⁴ près |
| Résultat d'une commande | `{ ok: true }` ou un code | un succès peut porter `events` (`cardPlayed`, `cardCreated`, `mapCleared`). Un système peut aussi en rendre : `pickupSystem` annonce `lootPicked` à qui gagne une carte |
| Événement | à tous | `playerId` du destinataire, `null` pour tous |
| Catalogues | lus dans `content/` | dérivés de l'état par `matchContent(state)` (`engine/content.ts`) : les cartes créées en partie en font partie |
| Tests | à côté du fichier | plus les dossiers `Testing/` (outils de test), que seuls des tests importent |
| Non-régression des règles | non défini | `engine/Testing/reference.test.ts` rejoue quatre parties scriptées et compare chaque pas à sa trace (`engine/Testing/reference/`). Une trace qui change est un changement de règle ; voulu, `npm run engine:record` les réenregistre |
| Avant la partie | hors périmètre | la room attend ses joueurs (`rooms/lobby/` : places, hôte, politique de configuration) puis lance la partie. Phase, configuration et places sont dans `MatchSchema` (`rooms/sync/lobby.sync.ts`) et en métadonnées, pour la liste des lobbies |
| Places | non défini | désignées par leur rang, tenues par un compte. En attente, une place quittée est rendue ; en partie, elle reste à son compte, qui seul peut y revenir. Une seconde connexion du même compte est refusée |
| Messages | un fichier par action | plus `contracts/messages.ts` : la table nom → Dto, que le client et la room lisent |
| Commande avant la partie | non défini | refusée avec `PLAYER_NOT_FOUND` |
| Fixtures de départ | non défini | `content/fixtures.ts` les définit (spawn, sacred-tree). Leurs cases sont tirées hors du moteur (R8) : `fixtureSetupOf(config)` (`content/lobbyConfig.ts`) donne une fonction de placement par type de fixture (`FixturePlacement`, `content/matchLayout.ts` : au hasard, ou les cases écrites du preset du lobby, `content/lobbyPresets/`), `LobbyPolicy.layoutFor` les appelle avec l'aléa de la room (`planMatchLayout`), et `MatchRoom.start` remet le résultat, une donnée (`MatchLayout`), à `GameEngine.placeFixtures` |
| Loots | non défini | `content/loots.ts` dit les types de pickup, leur nombre et leur rythme de réapparition ; `content/cards/Loot/` déduit une carte de loot de chaque pouvoir : une carte behavior, qui donne ce pouvoir à une cellule vivante. Les pickups du lancement sont dans la disposition (`MatchLayout.pickups`), avec une graine que la room tire : le moteur en déduit ses propres tirages (`drawIndex`, `engine/loots/loots.ts`) et reste déterministe (R8). Chaque carte gagnée est un exemplaire neuf, à la capacité tirée selon `LOOT_CAPACITY_ODDS` : son identifiant (`loot:poison:2#7`, `content/cards/CardCopy.ts`) porte sa signature (pouvoir et capacité), puis son numéro, et suffit à la refaire (`CardCatalog.getCard`). Le Schema ne le décrit donc pas : seule la main de son joueur le cite |
| Cellule sans joueur | non défini | `NEUTRAL_PLAYER_ID` et `NEUTRAL_TEAM_ID` (`content/players.ts`, `content/teams.ts`) ; dans le Schema, `owner = NEUTRAL_OWNER_RANK` |
| Fin de partie | hors périmètre | `victorySystem` nomme l'équipe gagnante (`state.objectives.winnerTeamId`) ; dès lors `step` ne fait plus avancer le temps et refuse chaque commande avec `MATCH_ENDED`. La room reste en phase `playing` : le vainqueur est un champ de l'état (`MatchSchema.winnerTeamId`, vide tant que la partie se joue), qu'un client qui revient retrouve. Le résultat n'est pas enregistré |
| Identifiant d'une carte créée | non défini | `custom:<uuid>`, fourni par la room (R8) : unique entre les parties |
| Vue d'un lobby | non défini | `content/lobby.ts` (`LobbyView`, `SeatView`, `canEnter`, `readyToStart`) et `matchSettingsOf` (`content/lobbyConfig.ts`), seule traduction d'un réglage de lobby en règle de partie |
| Client | lit le Schema | le lit par `Net/Utilities/MatchFrames.ts` et `Lobby/Sessions/MatchSession.ts` (`apps/client/code`), qui le traduisent en trames pour sa réplique ECS ; les clés touchées viennent des changements bruts du décodeur |
| Paquets du client | un client | trois : `apps/client` tient tout ce qui tourne sans affichage (noyau ECS, réplication, entrées, extractions, enchaînement des écrans, textes en clés) ; `apps/game` est son affichage Pixi (2D), `apps/game-v2` son affichage Three.js (3D) avec une interface React. Les deux affichages coexistent et ne se lisent pas. Une feature porte le même nom dans les trois (`client/code/Map`, `game/code/Map`, `game-v2/code/Map`) : c'est la même, répartie entre son état (`main.ts`) et sa vue (`view.ts`, `Rendering/`, et pour `game-v2` `components/`, `hooks/`, `utils/`) |
| Commandes de réglage | absentes | `clearMap`, `setSpeed`, `setCardRules`, `giveCard`, `removeCard`, `setWeatherOverride`, acceptées d'un serveur de développement seulement ; sinon `commandRejected` avec `NOT_ALLOWED` |
| Services | importés par la room | remis à la room par sa fabrique, pour que les tests en donnent de faux |
| Deck | `loadShuffledDeck` | `loadAccountCards` (`services/account/deck.service.ts`) : la collection du compte et son deck tel qu'il se joue (`resolveDeck`), sans mélange : le jeu n'a pas de pioche. La room le lit à l'entrée du joueur et le donne à `addPlayer` (`hand`, `cards`) |
| Règles de deck | non défini | `content/deck.ts` : `DECK_SIZE`, `COLLECTION_SIZE`, `deckIssues`, `resolveDeck`, deck par défaut = cartes `inStartingHand`. Le client les lit pour son écran de deck |
| Carte créée en partie | non défini | ne vit que dans sa partie, sans limite de nombre. Le joueur la tient en propre (`PlayerState.ownCards`, privé comme sa main) : il peut la remplacer (`createCard` avec `editedCardId`) et la retirer (`discardCard`). Une carte avec laquelle il est entré est verrouillée : la modifier en ajoute une copie, la retirer est refusé (`CARD_LOCKED`) |
| Carte gardée | non défini | seulement si son auteur le demande (`createCard` avec `save`) : après le pas qui l'a acceptée, sans l'attendre (R7), la room appelle `collection.save` et répond `cardSaved` (`saved`, `full`, `unavailable`). Une collection ne garde pas deux fois le même dessin (`cardSignature`, `content/cards/CardSignature.ts` : motif, essences et pouvoirs, sans la place dans la grille), et la nouvelle version d'une carte gardée la remplace sous son identifiant |
| Carte créée avant la partie | non défini | entre au catalogue de la partie avec son joueur (`PlayerSeed.cards`), par les mêmes contrôles qu'une création ; refusée, elle sort de sa main |
| Jeton | `verifyToken` appelé dans la room | `rooms/authenticated.ts` ferme une room aux clients sans compte (`static onAuth`) ; le compte se lit dans `client.auth.accountId` |
| Comptes | non défini | e-mail et mot de passe par `@colyseus/auth` : seules ses routes `register`, `login` et `userdata` sont montées (ni connexion anonyme, ni mot de passe oublié, ni OAuth). Les codes de refus et les bornes sont dans `contracts/account.ts` |
| Base | non défini | Postgres par Drizzle : tables `accounts`, `created_cards`, `decks` dans `services/db/tables.ts`, migrations générées (`db:generate`) et appliquées par `migrate.ts` (`db:migrate`) |
| Hors partie | non défini | `http/` : routes de compte (`account.routes.ts`), de collection et de deck (`collection.routes.ts`), réunies par `routes.ts`. Leur contrat est dans `contracts/account.ts` et `contracts/collection.ts` |
| Processus | `app.config.ts` | plus `index.ts` (écoute), `migrate.ts` (base) et `ServerEnv.ts` (seule lecture de l'environnement) |

### Règles ajoutées

- `playerId` est l'`accountId`. L'équipe et la place d'un joueur sont des données, remises à `GameEngine.addPlayer`.
- Une règle de calcul que le client affiche aussi (coût d'une carte, validité d'un dessin, projection d'un motif, agrégation d'un attribut, croissance) est une fonction pure de `content/`. Il n'en existe pas de copie côté client.
- Le client n'importe rien de `apps/server`, et le serveur rien de `apps/client`, de `apps/game` ni de `apps/game-v2`. Ce que les deux lisent est dans `apps/shared` (`contracts/`, `content/`, et `schema/` dont le client ne prend que le type), qui n'importe aucun des deux.
- `apps/client` ne charge aucun renderer, ni React, et n'importe rien de `apps/game` ni de `apps/game-v2` : un affichage lit le client, jamais l'inverse, et un affichage ne lit pas l'autre. Ce qui ne dépend pas de la façon de dessiner n'existe qu'une fois, dans `apps/client`.
- `apps/client` n'écrit aucune phrase : il rend des `Message` (`apps/client/code/Core/I18n/`), que chaque affichage traduit.
- Dans `apps/game-v2`, la scène Three.js est écrite par des systèmes de phase `Render`, comme la scène Pixi ; React ne lit jamais le monde. Un système de rendu publie un modèle de vue dans un magasin (`ViewStore`), un composant le lit et renvoie ses intentions dans les files d'évènements de la feature. Les règles du front React sont dans `apps/game-v2/doc/`.
- Une valeur d'équilibrage se change à un seul endroit de `content/` ; les tests en dérivent leurs attentes.
- La géométrie de la carte passe par une grille, `MapGrid` (`content/map/grid.ts`) : cases voisines, addition d'un décalage à une position (`translate`), distance, cases à portée, et tours de la grille (`rotations`, `rotateOffset`), qui servent à lire une forme dans tous les sens. Ni une cellule, ni une carte, ni une commande n'a d'orientation. Deux grilles répondent à cette interface : `squareGrid` (cases carrées, 8 voisines, 4 tours) et `hexGrid` (cases hexagonales, 6 voisines, 6 tours) ; `createMapGrid` (`content/map/mapGrid.ts`) choisit entre elles, et le contrat commun est testé sur les deux (`content/map/Testing/mapGridContract.ts`). Le rangement des cases est le même pour toute grille, ligne par ligne (`packIndex`, `unpackIndex`, `isInBounds`). Le plateau porte la forme de ses cases (`BoardState.kind`) et le moteur lit sa grille par `gridOf(board)` ; le client la lit dans `GridState.geometry`. Aucun calcul de voisinage, de distance ou de rotation n'est écrit ailleurs. Les deux grilles sont jouables. Le type de cases est un réglage du salon (`gridKind` de `content/lobbyConfig.ts`, « Cells » dans le formulaire ; les presets restent en cases carrées) : il suit la configuration du salon jusqu'au client, sans champ de Schema en plus, et arrive au moteur par `MatchConfig.map.gridKind`.
- Le contenu qui nomme des cases est écrit une fois, en fonction de la forme de la grille (`GridShape` de `content/map/grid.ts` : voisines, cases à côté, tours), et résolu par type de grille (`byGridKind`, `content/map/mapGrid.ts`) : formes de naissance (`birthShapeForm`), cases des rejetons d'un arbre (`evolution.sapling`), comportements du jeu (`builtinBehaviorsOf`), pouvoirs (`cardPowersOf`), comportements d'essence (`essenceCellBehaviors`), dépôts de spores (`sporeDropOffsetsOf`), portée du soin (`rangeOffsets`). Les identifiants sont les mêmes sur toute grille : le `BehaviorCatalog` d'une partie tient la version de sa grille (`createMatchContent(…, gridKind)`, et `cardContentBehaviors` pour le moteur comme pour le client). Les comptes de voisines d'une règle sont bornés par la grille (`validateBehaviorDefinition`).
- Une carte a un motif par type de grille (`CardDefinition.patterns`, `content/cards/CardPatterns.ts`). Un motif d'une seule cellule vaut sur toute grille ; une carte sans motif pour la grille d'une partie n'y est pas jouable : elle n'entre ni au catalogue (`MatchContent.unplayableCardIds`) ni en main. En cases hexagonales se jouent aujourd'hui les cartes d'une cellule ; les motifs hexagonaux des autres cartes à plusieurs cellules restent à dessiner. Une carte créée est dessinée pour la grille de sa partie (`createCustomCard(draft, gridKind)`), et un compte garde un dessin par type de grille (`CollectionCard.drawings`, `content/deck.ts`) : une partie ne reçoit que les dessins de sa grille (`deckEntry`). Une ligne gardée avant cela se lit comme un dessin en cases carrées (`keptCard`, `services/account/collection.service.ts`), sans migration ; une essence ou un pouvoir retiré du jeu en est ôté à la lecture (`withKnownContent`, `content/deck.ts`).
- Côté client, tout ce qui place ou dessine une case passe par un `MapDisplay` (`apps/client/code/Core/Display/`) : `squareDisplay` ou `hexDisplay`, choisi par `createMapDisplay` d'après la grille de la partie. Carte, portée de semis, spores, aperçu de pose, motif des cartes et grille du créateur n'ont pas d'autre géométrie d'écran.
- Une grille trace aussi des chemins, de case à côté en case à côté (`adjacentOffsets` : les 4 côtés d'une case carrée, les 6 d'une case hexagonale). `MapGrid.findStraightPath(from, to)` donne la ligne droite, extrémités comprises : c'est la ligne du décalage qui les sépare (`GridShape.straightLine`), la même d'où qu'elle parte, et qui se prolonge en se reprenant de son bout. `MapGrid.findContourningPath(from, to, isBlocked)` donne le plus court chemin qui évite des cases, par A\* (`content/map/pathfinding.ts`, écrit une fois pour toute grille : `F = G + H`, `G` = pas déjà faits, `H` = `stepLength(offsetBetween(case, cible))`, soit la distance de Manhattan en cases carrées et le plus grand des trois écarts cube en cases hexagonales ; à égalité, le plus petit `F`, puis le plus grand `G`, puis le plus petit index, pour que le chemin soit le même partout). La grille n'a pas d'état : c'est l'appelant qui dit ce qui bloque. `[]` veut dire « aucun chemin ». Une ligne droite peut frôler l'extérieur le long d'un bord en zigzag d'une carte hexagonale : comme pour `translate`, l'appelant vérifie `contains`.
- Chaque joueur a au plus un waypoint : une case qu'il désigne, et que ses cellules peuvent viser. C'est une donnée du plateau (`BoardState.waypoints`, `engine/board/waypoints.ts`), posée, déplacée ou retirée par la commande `setWaypoint` (`position: null` le retire) : gratuite, à tout moment, sur toute case de la carte, occupée ou non. Il est privé : `PlayerSchema.waypoint` (index de case, `NO_WAYPOINT` sans waypoint) porte `.view()` (R6), comme la main. Chaque pose lui donne une `revision` nouvelle (`BoardState.waypointRevision`) : une règle sait qu'il a bougé sans avoir à retenir où il est. `clearMap` n'y touche pas. Côté client, il se pose d'un clic droit (`GAME_COMMANDS.placeWaypoint`) et appartient à la feature Map.
- Une règle d'évolution peut donner un état à un comportement du nouveau-né (`EvolutionBirth.behaviorState`) : `evolutionSystem` le pose après l'héritage, et le retire des parents de la naissance acceptée. C'est ainsi que court un Sprout 2 (`evolution.waypoint-run` pour l'essence, `cell.waypoint-runner` pour la cellule ; règle pure dans `engine/plants/evolution/waypointRun.ts`, lecture partagée avec le client dans `content/runners.ts`) : une course n'a qu'une tête, la cellule qui porte l'état `runner` ; elle fait naître une case tous les `bufferCycles` cycles, vers le waypoint de son joueur puis tout droit au-delà, en contournant par `findContourningPath` ce qui n'est pas de son essence et de son équipe ; son nouveau-né devient la tête, elle une traînée sans état. L'état porte un cap (case de départ, direction, rang, `revision` du waypoint visé), jamais la case du waypoint : les comportements d'une cellule sont publics dans le Schema. Reproductibilité et rythme du Sprout 2 se règlent dans `content/essences.ts`.
- Un comportement déclare ce que le joueur en voit : une icône et une couleur (`display`, `content/behaviorDisplay.ts`). L'icône est un nom du jeu, pris dans une liste fermée ; chaque affichage lui répond par son propre dessin (Lucide dans `apps/game-v2/code/Plants/`), et `content/` ne connaît aucune bibliothèque d'icônes. Un comportement sans `display` ne se montre pas ; un pouvoir de carte en a toujours un. Aucune règle du moteur ne le lit.
- Un comportement `removeOnCast` (`content/behaviors.ts`, pouvoir Thornburst) quitte la cellule dès qu'il s'est déclenché, même réduit au silence : `createLifecycleResolution` le déplace de `behaviors` vers `bequest`, que rien ne réplique. Toute règle d'héritage lit `heritageOf` (`engine/board/board.ts`), jamais `behaviors` seul : il se transmet donc encore.
- `life`, `maximumLife` et `reproductionPoints` d'une cellule ne s'écrivent que dans `engine/attributes/writes.ts`.
- Un coup passe par `applyHit` (`engine/attributes/writes.ts`), en trois étapes : détourner (attribut de case `guard`), atténuer (`damageResistance`), appliquer. Seul un coup porté par une cellule se détourne, vers les cellules de la même équipe qui gardent la case (`engine/attributes/guard.ts`) ; un coup du monde (météo) ne se détourne pas. Une règle qui protège une cellule pose un modificateur, elle n'ajoute pas d'étape.
- Une cellule est réduite au silence quand l'attribut de case `silence` de sa case est positif (`engine/attributes/silence.ts`, seul lecteur). Elle n'a plus de pouvoir : `createLifecycleResolution` (`engine/plants/lifecycle.ts`) n'empile aucun de ses hooks d'apparition, de naissance, de cycle ou de mort ; elle vit et se reproduit comme avant. Le silence bloque un déclenchement, pas un modificateur déjà posé, et un effet de naissance manqué ne revient pas. Une règle qui fait taire une cellule pose un modificateur `silence`, elle n'ajoute ni type d'effet ni type de comportement (pouvoir `Silencer`, `content/cards/CardPower.ts`). La base d'un attribut de case est `tileAttributeBase` (`content/attributes.ts`), lue par le moteur comme par le client.
- L'évolution d'un cycle est un seul système (`evolutionSystem`) : générations, compétition des naissances, héritage et fusion sont ses étapes, des fonctions pures de `engine/plants/evolution/`. Rien ne passe d'un système à l'autre hors de l'état.
- `state.plants.condemned` est le seul état de passage d'un pas : les cellules condamnées par l'évolution puis par la météo, que `lifecycleSystem` fait mourir et vide. Il est vide entre deux pas.
- Deux commandes du même pas s'exécutent l'une après l'autre : la seconde voit ce que la première a changé.
- L'état du moteur est une donnée simple, jamais gelée (`Object.freeze`) : `structuredClone` le recopie tel quel, et seul le moteur l'écrit. Ce qui en sort vers les clients passe par `syncMatch`.
- `MatchConfig.extraBehaviors` ajoute des comportements au catalogue d'une partie. Seuls les tests s'en servent aujourd'hui.
- `sessionId` ne sort pas de `MatchRoom` : places, moteur et Schema ne connaissent que le compte.
- Une cellule capturable porte sa propre condition : un comportement `cell.capturable` (`content/behaviors.ts`) dit ce qu'il faut (`CaptureCondition`, une variante par condition) et quels comportements la capture lui accorde (`grants`). `captureSystem` fait avancer la progression, gardée dans l'instance du comportement, et change le propriétaire ; une cellule capturée se recapture.
- « Capturé » veut dire « appartient à un joueur ». Les points (`cell.score`, recomptés à chaque pas par `scoreSystem`) et le décompte de la victoire se déduisent du plateau : rien n'est ajouté ni retiré à la main, une recapture ou une carte vidée les remet d'elles-mêmes d'aplomb.
- La victoire se compte par équipe : les sacred-trees que tiennent ses joueurs, contre `rules.victory.sacredTrees` (réglage `sacredTreesToWin` du lobby, borné par `sacredTreeCount`). Sans sacred-tree, la partie n'a pas de fin.
- Un spore est une donnée du plateau (`state.board.spores`, à côté de `cells`) : une case porte une cellule ou un spore, jamais les deux. `insertCell` et `dropSpore` (`engine/board/board.ts`) tiennent cet invariant, pour tous les chemins de pose : aucune règle n'efface un spore elle-même. Dans le Schema, `spores` a la même clé que `cells` (l'index de case) et `owner` = rang du joueur.
- Les spores se déposent par un effet de monde, `drop-spore`, qu'un comportement `lifecycle.effects` déclare comme les autres (pouvoir Spore, `content/cards/CardPower.ts`). Leur germination est un système, `sporeSystem`, qui tourne à chaque pas, avant `lifecycleSystem` : il lit `comesOfAge` (`engine/plants/growth.ts`), seul endroit qui dit quand une cellule devient adulte. Forme du dépôt, voisinage de germination et transmission du pouvoir se changent dans `content/spores.ts`, et nulle part ailleurs.
- Une cellule garde ce qui l'a fait naître (`CellState.origin`, `content/cellOrigins.ts`) : `card`, `evolution`, `effect`, `spore` ou `fixture`, posé par chacun des cinq chemins de naissance. Seules les origines de `SPORE_GERMINATING_ORIGINS` (`content/spores.ts`, par défaut `card`) font germer un spore : la plante qui pousse sur un spore ne fait rien germer à son tour. Comme `newborn`, l'origine sert aux règles et ne quitte pas le moteur : elle n'est pas dans le Schema.
- La carte Spawn reste au catalogue, mais n'est plus donnée ni proposée aux decks (`BUILT_IN_CARDS`) : le spawn est posé au lancement.
- Un pickup n'est à personne et ne dit que son type. `pickupSystem` tourne à chaque pas, après toutes les naissances du pas et avant `lifecycleSystem` : `stepOn` va au joueur dont une cellule est sur la case, `surround` à celui qui tient toutes les voisines (`surroundingPlayerAt`, la même règle que la capture) ; une cellule arrivée sur un `surround` le détruit. Aucun chemin de naissance n'a à connaître les pickups. Ils sont une couche à part (`state.loots.pickups`) : une case peut porter un spore et un pickup.
- Le loot se tire au ramassage, dans le LootPool du joueur (`state.loots.pools`), et en sort. La famille la plus présente parmi les cellules qui ramassent (celle de la case pour `stepOn`, les voisines pour `surround`) impose la sienne : seul un loot dont le pouvoir accepte cette famille peut sortir (`leadingFamilies`, `systems/pickup.system.ts`). À égalité, toutes les familles en tête comptent ; si elles n'ont rien à donner, le pickup est perdu. Un LootPool ne contient que des cartes à usage unique (`addLoot`, `engine/loots/pools.ts`, par où un évènement de la partie en ajoute) ; par défaut, les cartes de loot du jeu. Une carte de loot (`CardDefinition.loot`) n'entre dans aucun deck. Les LootPools ne sont pas dans le Schema.
- Une carte pose des cellules sur des cases vides, sauf une carte behavior (`CardDefinition.graft`) : elle ne pose rien et donne son pouvoir aux cellules vivantes de sa zone, la case visée et ce qui est à moins de `capacity` pas d'elle (`graftPower`, `engine/commands/graftPower.ts`, appelé par `playCard` : le message réseau est le même). Toute cellule d'une famille du pouvoir convient, à n'importe qui, sans portée de semis ; elle est refusée si elle le porte déjà. Elle coûte le prix du pouvoir seul. Les effets d'apparition de ce seul pouvoir ont lieu au `lifecycleSystem` du même pas ; ses effets de naissance aussi, ou à la taille adulte d'une cellule qui pousse (`state.plants.grafts`).
- `clearMap` repose les fixtures et les pickups de départ (`state.layout`) : sans spawn, plus rien ne pourrait se poser. Mains et LootPools ne changent pas.

### Limites connues

- Une partie en cours dont un joueur est parti n'est pas verrouillée, pour que son compte puisse la rejoindre par son identifiant. Un `joinOrCreate` d'un autre compte pourrait la choisir et être refusé au lieu de créer une room ; le client du jeu ne s'en sert pas.
- Le client recalcule deux règles que le moteur a déjà, contre la règle « pas de copie côté client » : la portée de semis qu'il dessine (`Map/Utilities/SeedRange.ts`, à côté de `engine/cards/seeding.ts` : quelles cellules sèment, lu de chaque côté dans son propre état ; les cases qu'une cellule couvre viennent des deux côtés de `MapGrid.forEachIndexWithinRange`) et la saison d'un cycle (`Season/Resources/SeasonCalendar.resource.ts`, à côté de `engine/season/season.ts`).

Ces frontières sont vérifiées par ESLint : `life/server-layers` (tableau de la section 6), `life/package-boundaries` (`apps/shared` ne lit que lui-même, le serveur et le client le lisent sans se lire l'un l'autre, `apps/game` et `apps/game-v2` lisent `apps/client`), `life/pixi-only-in-views` (PixiJS dans les seuls fichiers de rendu de `apps/game`), `life/three-only-in-views` (Three.js dans les seuls fichiers de rendu de `apps/game-v2`), `life/react-only-in-components` (React dans les seuls composants, hooks et primitives de `apps/game-v2`) et les interdits de R8 dans `engine/`.
