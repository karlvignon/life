/**
 * Banc de mesure du lot 0 : que coûte une partie entière portée par le Schema
 * Colyseus ? Jetable : il ne sert qu'à décider si les cellules peuvent
 * quitter les messages `frame`, et sous quelle forme.
 *
 *   npx tsx apps/server/bench/matchSchema.bench.ts
 *
 * Trois porteurs sont comparés sur les mêmes changements :
 *
 * - `détaillé` : une cellule est un Schema, ses comportements un tableau de
 *   Schemas (la traduction directe de `CellRecord`) ;
 * - `compact`  : `lifeId` en entier, comportements en une seule chaîne ;
 * - `trame`    : ce que fait le serveur aujourd'hui, des `CellRecord` en
 *   message (mesuré en JSON, proche de ce que pèse le msgpack de Colyseus).
 *
 * L'encodage du Schema suit `SchemaSerializer` de `@colyseus/core` : un
 * passage partagé, puis un passage par `StateView`.
 */
import {
  Decoder,
  Encoder,
  type Schema,
  schema,
  StateView,
  t,
} from "@colyseus/schema";

// --- État simple, tel que le tiendrait le moteur --------------------------

interface BehaviorState {
  behaviorId: string;
  inheritanceRemaining: number;
}

interface CellState {
  sequence: number;
  essenceId: string;
  life: number;
  maximumLife: number;
  reproductionPoints: number;
  owner: number;
  rotation: number;
  bornAtCycle: number;
  behaviors: BehaviorState[];
}

const ESSENCES = ["mushroom", "flora", "tree", "conway", "highlife"];
const BEHAVIORS = [
  "evolution.life-like",
  "seed-range:4",
  "poison",
  "weather.cold",
];
const CLIENTS = 8;
const STEPS = 40;
const TICK_MS = 50;

/** Générateur déterministe : le banc donne les mêmes chiffres à chaque fois. */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function createCell(
  random: () => number,
  sequence: number,
  cycle: number,
): CellState {
  return {
    sequence,
    essenceId: ESSENCES[Math.floor(random() * ESSENCES.length)]!,
    life: 100,
    maximumLife: 100,
    reproductionPoints: 10,
    owner: Math.floor(random() * CLIENTS),
    rotation: 0,
    bornAtCycle: cycle,
    behaviors: BEHAVIORS.slice(0, 2 + Math.floor(random() * 2)).map(
      (behaviorId) => ({ behaviorId, inheritanceRemaining: -1 }),
    ),
  };
}

// --- Porteurs -------------------------------------------------------------

/** Ce qu'un porteur fait d'un pas, et ce qu'il en coûte. */
interface Carrier {
  readonly name: string;
  /** Reporte les cases touchées et encode pour chaque client. */
  step(cells: Map<number, CellState>, touched: Set<number>): Uint8Array;
  /** État complet pour un client qui arrive. */
  join(cells: Map<number, CellState>): Uint8Array;
  /** Ce que fait le client d'un envoi. */
  decode(bytes: Uint8Array): void;
}

const CardSchema = schema({ id: t.string() }, "Card");
const PlayerSchema = schema(
  {
    stamina: t.float32(),
    handCount: t.uint8(),
    hand: t.array(CardSchema).view(),
  },
  "Player",
);

/** Monte un état, ses joueurs et leurs vues autour d'un Schema de cellule. */
function schemaCarrier<TCell extends Schema>(
  name: string,
  CellType: new () => TCell,
  write: (view: TCell, cell: CellState, fresh: boolean) => void,
  identityOf: (view: TCell) => number,
): Carrier {
  const MatchSchema = schema(
    { players: t.map(PlayerSchema), cells: t.map(CellType as never) },
    `Match-${name}`,
  );
  const state = new MatchSchema();
  const cellViews = state.cells as unknown as {
    get(key: string): TCell | undefined;
    set(key: string, value: TCell): void;
    delete(key: string): void;
  };
  const encoder = new Encoder(state);
  const views: StateView[] = [];
  for (let client = 0; client < CLIENTS; client++) {
    const player = new PlayerSchema();
    player.stamina = 100;
    player.handCount = 5;
    for (let card = 0; card < 5; card++) {
      const item = new CardSchema();
      item.id = `card-${card}`;
      player.hand.push(item);
    }
    state.players.set(`account-${client}`, player);
    const view = new StateView();
    view.add(player);
    views.push(view);
  }
  const decoder = new Decoder(new MatchSchema());

  function sync(cells: Map<number, CellState>, touched: Iterable<number>) {
    for (const index of touched) {
      const key = String(index);
      const cell = cells.get(index);
      if (!cell) {
        cellViews.delete(key);
        continue;
      }
      let view = cellViews.get(key);
      const fresh = !view || identityOf(view) !== cell.sequence;
      if (fresh) {
        view = new CellType();
        write(view, cell, true);
        cellViews.set(key, view);
      } else {
        write(view!, cell, false);
      }
    }
  }

  return {
    name,
    step(cells, touched) {
      sync(cells, touched);
      const it = { offset: 0 };
      encoder.encode(it);
      const offset = it.offset;
      let first: Uint8Array | null = null;
      for (const view of views) {
        const encoded = encoder.encodeView(view, offset, it);
        first ??= Uint8Array.from(encoded);
      }
      encoder.discardChanges();
      return first!;
    },
    join(cells) {
      sync(cells, cells.keys());
      const it = { offset: 0 };
      encoder.encodeAll(it);
      const bytes = Uint8Array.from(
        encoder.encodeAllView(views[0]!, it.offset, { ...it }),
      );
      encoder.discardChanges();
      return bytes;
    },
    decode(bytes) {
      decoder.decode(bytes);
    },
  };
}

const BehaviorSchema = schema(
  {
    behaviorId: t.string(),
    inheritanceRemaining: t.int16(),
    cursor: t.int16(),
  },
  "Behavior",
);

const DetailedCell = schema(
  {
    lifeId: t.string(),
    essenceId: t.string(),
    life: t.float32(),
    maximumLife: t.float32(),
    reproductionPoints: t.float32(),
    owner: t.uint8(),
    rotation: t.uint16(),
    bornAtCycle: t.uint32(),
    behaviors: t.array(BehaviorSchema),
  },
  "DetailedCell",
);

const CompactCell = schema(
  {
    /** Rang de naissance : le client refait `life:<n>`. */
    life: t.float32(),
    maximumLife: t.float32(),
    reproductionPoints: t.float32(),
    sequence: t.uint32(),
    essenceId: t.string(),
    owner: t.uint8(),
    rotation: t.uint16(),
    bornAtCycle: t.uint32(),
    /** `id:budget:curseur` séparés par des virgules. */
    behaviors: t.string(),
  },
  "CompactCell",
);

function detailedCarrier(): Carrier {
  return schemaCarrier(
    "détaillé",
    DetailedCell,
    (view, cell, fresh) => {
      if (fresh) {
        view.lifeId = `life:${cell.sequence}`;
        view.essenceId = cell.essenceId;
        view.owner = cell.owner;
        view.rotation = cell.rotation;
        view.bornAtCycle = cell.bornAtCycle;
        for (const behavior of cell.behaviors) {
          const item = new BehaviorSchema();
          item.behaviorId = behavior.behaviorId;
          item.inheritanceRemaining = behavior.inheritanceRemaining;
          item.cursor = -1;
          view.behaviors.push(item);
        }
      }
      view.life = cell.life;
      view.maximumLife = cell.maximumLife;
      view.reproductionPoints = cell.reproductionPoints;
    },
    (view) => Number(view.lifeId.slice(5)),
  );
}

function compactCarrier(): Carrier {
  return schemaCarrier(
    "compact",
    CompactCell,
    (view, cell, fresh) => {
      if (fresh) {
        view.sequence = cell.sequence;
        view.essenceId = cell.essenceId;
        view.owner = cell.owner;
        view.rotation = cell.rotation;
        view.bornAtCycle = cell.bornAtCycle;
        view.behaviors = cell.behaviors
          .map(
            ({ behaviorId, inheritanceRemaining }) =>
              `${behaviorId}:${inheritanceRemaining}`,
          )
          .join(",");
      }
      view.life = cell.life;
      view.maximumLife = cell.maximumLife;
      view.reproductionPoints = cell.reproductionPoints;
    },
    (view) => view.sequence,
  );
}

/** Le protocole actuel : des `CellRecord` complets et des index de cases vidées. */
function frameCarrier(width: number): Carrier {
  const text = new TextEncoder();
  const reader = new TextDecoder();
  const record = (index: number, cell: CellState) => ({
    x: index % width,
    y: Math.floor(index / width),
    lifeId: `life:${cell.sequence}`,
    essenceId: cell.essenceId,
    life: cell.life,
    maximumLife: cell.maximumLife,
    reproductionPoints: cell.reproductionPoints,
    playerId: `player-${cell.owner + 1}`,
    teamId: `team-${(cell.owner % 2) + 1}`,
    rotationDegrees: cell.rotation,
    behaviors: cell.behaviors,
    bornAtCycle: cell.bornAtCycle,
  });
  const frame = (cells: Map<number, CellState>, indexes: Iterable<number>) => {
    const upserts = [];
    const removed = [];
    for (const index of indexes) {
      const cell = cells.get(index);
      if (cell) upserts.push(record(index, cell));
      else removed.push(index);
    }
    return text.encode(JSON.stringify({ cells: { upserts, removed } }));
  };
  return {
    name: "trame",
    step: (cells, touched) => frame(cells, touched),
    join: (cells) => frame(cells, cells.keys()),
    decode(bytes) {
      JSON.parse(reader.decode(bytes));
    },
  };
}

// --- Scénarios ------------------------------------------------------------

interface Board {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  /** Part des cases occupées. */
  readonly occupancy: number;
}

interface Activity {
  readonly name: string;
  /** Part des cellules dont la vie change à chaque cycle. */
  readonly lifeChange: number;
  /** Part des cellules qui meurent et sont remplacées à chaque cycle. */
  readonly turnover: number;
}

const BOARDS: ReadonlyArray<Board> = [
  {
    name: "100×100 à 30 % (défaut, partie courante)",
    width: 100,
    height: 100,
    occupancy: 0.3,
  },
  { name: "100×100 pleine", width: 100, height: 100, occupancy: 1 },
  {
    name: "200×200 pleine (maximum du lobby)",
    width: 200,
    height: 200,
    occupancy: 1,
  },
];

const ACTIVITIES: ReadonlyArray<Activity> = [
  { name: "calme   (1 % de vie)", lifeChange: 0.01, turnover: 0 },
  {
    name: "vivant  (20 % de vie, 10 % de naissances)",
    lifeChange: 0.2,
    turnover: 0.1,
  },
  { name: "météo   (100 % de vie)", lifeChange: 1, turnover: 0 },
];

interface Measure {
  stepP95: number;
  patchMean: number;
  decodeP95: number;
  joinBytes: number;
  joinMs: number;
  joinDecodeMs: number;
}

function percentile(values: number[], ratio: number): number {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[
    Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))
  ]!;
}

function measure(board: Board, activity: Activity, carrier: Carrier): Measure {
  const random = createRandom(0x51f15e);
  const cells = new Map<number, CellState>();
  let sequence = 0;
  const count = board.width * board.height;
  for (let index = 0; index < count; index++) {
    if (random() < board.occupancy) {
      cells.set(index, createCell(random, ++sequence, 0));
    }
  }

  const joinStart = performance.now();
  const joined = carrier.join(cells);
  const joinMs = performance.now() - joinStart;
  const joinDecodeStart = performance.now();
  carrier.decode(joined);
  const joinDecodeMs = performance.now() - joinDecodeStart;

  const stepTimes: number[] = [];
  const decodeTimes: number[] = [];
  const patchSizes: number[] = [];
  const touched = new Set<number>();
  for (let step = 1; step <= STEPS; step++) {
    for (const [index, cell] of cells) {
      const draw = random();
      if (draw < activity.turnover) {
        cells.set(index, createCell(random, ++sequence, step));
        touched.add(index);
      } else if (draw < activity.turnover + activity.lifeChange) {
        // Toujours une valeur nouvelle : chaque cellule tirée change vraiment.
        cell.life = 1 + 99 * random();
        touched.add(index);
      }
    }
    const stepStart = performance.now();
    const patch = carrier.step(cells, touched);
    stepTimes.push(performance.now() - stepStart);
    touched.clear();

    const decodeStart = performance.now();
    carrier.decode(patch);
    decodeTimes.push(performance.now() - decodeStart);
    patchSizes.push(patch.byteLength);
  }

  return {
    stepP95: percentile(stepTimes, 0.95),
    patchMean: patchSizes.reduce((sum, size) => sum + size, 0) / STEPS,
    decodeP95: percentile(decodeTimes, 0.95),
    joinBytes: joined.byteLength,
    joinMs,
    joinDecodeMs,
  };
}

const kilobytes = (bytes: number) =>
  `${(bytes / 1024).toFixed(0)} Ko`.padStart(8);
const milliseconds = (value: number) => `${value.toFixed(1)} ms`.padStart(9);

// L'encodeur grossit son tampon tout seul, en le signalant à chaque fois.
Encoder.BUFFER_SIZE = 16 * 1024 * 1024;

console.log(
  `${CLIENTS} clients avec StateView, ${STEPS} cycles par mesure, pas de ${TICK_MS} ms.`,
);
console.log(
  "Colonnes : serveur par cycle (95e centile) | patch moyen | décodage client | entrée : taille, encodage, décodage\n",
);
for (const board of BOARDS) {
  console.log(`== ${board.name}`);
  for (const activity of ACTIVITIES) {
    console.log(`  ${activity.name}`);
    const carriers = [
      detailedCarrier(),
      compactCarrier(),
      frameCarrier(board.width),
    ];
    for (const carrier of carriers) {
      const result = measure(board, activity, carrier);
      console.log(
        `    ${carrier.name.padEnd(9)}${milliseconds(result.stepP95)} |${kilobytes(result.patchMean)} |${milliseconds(result.decodeP95)} |${kilobytes(result.joinBytes)},${milliseconds(result.joinMs)},${milliseconds(result.joinDecodeMs)}`,
      );
    }
  }
  console.log("");
}
