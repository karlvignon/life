import { schema, t, type SchemaType } from "@colyseus/schema";

/**
 * Contrat d'état : ce que les clients voient d'une room, de l'attente à la
 * partie. Seul `rooms/sync/` écrit ici (R2).
 *
 * Tout ce qui est ici est public, sauf la main d'un joueur et son waypoint
 * (`.view()`, R6).
 */

/** Une place de la room, avant et pendant la partie. */
export const SeatSchema = schema(
  {
    playerId: t.string(),
    label: t.string(),
    teamId: t.string(),
    teamLabel: t.string(),
    teamColor: t.uint32(),
    occupied: t.boolean(),
    connected: t.boolean(),
    host: t.boolean(),
  },
  "Seat",
);
export type SeatSchema = SchemaType<typeof SeatSchema>;

export const ClockSchema = schema(
  {
    /** Dernier cycle produit ; 0 avant le premier. */
    cycle: t.uint32(),
    /** Cycles par seconde. */
    stepsPerSecond: t.float64(),
  },
  "Clock",
);
export type ClockSchema = SchemaType<typeof ClockSchema>;

export const WeatherSchema = schema(
  {
    // La météo qui s'applique.
    cycle: t.uint32(),
    season: t.string(),
    windStrength: t.float64(),
    degrees: t.float64(),
    /** Faux : aucun réglage forcé, les trois champs suivants ne disent rien. */
    hasOverride: t.boolean(),
    overrideEnabled: t.boolean(),
    overrideWindStrength: t.float64(),
    overrideDegrees: t.float64(),
  },
  "Weather",
);
export type WeatherSchema = SchemaType<typeof WeatherSchema>;

export const CardRulesSchema = schema(
  { staminaCostsDisabled: t.boolean() },
  "CardRules",
);
export type CardRulesSchema = SchemaType<typeof CardRulesSchema>;

/** Ce que vaut `PlayerSchema.waypoint` quand le joueur n'en a pas posé. */
export const NO_WAYPOINT = -1;

/** Un joueur de la partie. La clé de `players` est son `accountId`. */
export const PlayerSchema = schema(
  {
    /** Rang d'entrée dans la partie : c'est par lui qu'une cellule le désigne. */
    rank: t.uint8(),
    label: t.string(),
    teamId: t.string(),
    stamina: t.float64(),
    maximumStamina: t.float64(),
    handCount: t.uint8(),
    /** Ce que valent les cellules qu'il possède (sacred-trees capturés). */
    points: t.uint16(),
    /** Identifiants des cartes en main. Privé : son propriétaire seul les reçoit. */
    hand: t.array("string").view(),
    /**
     * Celles de sa main qu'il a créées pendant cette partie : les seules
     * qu'il peut remplacer ou retirer. Privé, comme sa main.
     */
    ownCards: t.array("string").view(),
    /**
     * Index de la case de son waypoint ; `NO_WAYPOINT` s'il n'en a pas posé.
     * Privé : les autres joueurs ne savent pas ce qu'il vise.
     */
    waypoint: t.int32().view(),
  },
  "Player",
);
export type PlayerSchema = SchemaType<typeof PlayerSchema>;

/**
 * Une cellule vivante, sous sa forme compacte (mesure du lot 0). La clé de
 * `cells` est l'index de sa case (`packIndex`) : sa position s'en déduit.
 *
 * Ses trois attributs sont des `number` : un entier voyage exact et sur un
 * octet ou deux, une valeur à virgule à un dix-millième près
 * (`CELL_ATTRIBUTE_PRECISION`). C'est assez pour l'afficher, et trois fois
 * plus léger qu'un flottant exact sur une carte pleine.
 */
/** Écart maximal entre un attribut de cellule du moteur et ce qu'en reçoit un client. */
export const CELL_ATTRIBUTE_PRECISION = 1e-4;

export const CellSchema = schema(
  {
    /** Rang de naissance : son `lifeId` est `lifeIdOf(sequence)`. */
    sequence: t.uint32(),
    essenceId: t.string(),
    life: t.number(),
    maximumLife: t.number(),
    reproductionPoints: t.number(),
    /**
     * `rank` du joueur à qui elle appartient ; son équipe est la sienne.
     * `NEUTRAL_OWNER_RANK` : elle n'est à personne.
     */
    owner: t.uint8(),
    rotationDegrees: t.uint16(),
    bornAtCycle: t.uint32(),
    /** Ses comportements, par `encodeBehaviorInstances`. */
    behaviors: t.string(),
  },
  "Cell",
);
export type CellSchema = SchemaType<typeof CellSchema>;

/**
 * Un spore posé sur une case libre. La clé de `spores` est l'index de sa
 * case. Rien n'y change après le dépôt : il apparaît, puis disparaît ;
 * remplacé par celui d'un autre joueur, c'est une autre entrée.
 */
export const SporeSchema = schema(
  {
    /**
     * `rank` du joueur dont la plante l'a déposé ; son équipe est la sienne.
     * `NEUTRAL_OWNER_RANK` : la plante n'était à personne.
     */
    owner: t.uint8(),
  },
  "Spore",
);
export type SporeSchema = SchemaType<typeof SporeSchema>;

/**
 * Un pickup posé sur une case libre, à personne. La clé de `pickups` est
 * l'index de sa case. Rien n'y change après la pose. Ce qu'il donnera ne se
 * sait qu'au ramassage.
 */
export const PickupSchema = schema(
  {
    /** Rang de son type dans `PICKUP_KINDS`. */
    kind: t.uint8(),
  },
  "Pickup",
);
export type PickupSchema = SchemaType<typeof PickupSchema>;

/**
 * Un modificateur actif. La clé de `modifiers` est son rang de pose. Rien
 * n'y change après la pose : il apparaît, puis disparaît.
 */
export const ModifierSchema = schema(
  {
    /** Index de la case visée ; -1 quand il vise une cellule. */
    tile: t.int32(),
    /** Rang de naissance de la cellule visée ; 0 quand il vise une case. */
    cell: t.uint32(),
    key: t.string(),
    attribute: t.string(),
    operation: t.string(),
    value: t.float64(),
    /** Rang de naissance de la cellule qui l'a posé, et où elle était. */
    source: t.uint32(),
    sourceEssenceId: t.string(),
    sourceX: t.uint16(),
    sourceY: t.uint16(),
    /** Dernier cycle où il agit ; -1 : pas d'échéance. */
    expiresAfterCycle: t.int32(),
    /** Rang de naissance de la cellule dont la mort le retire ; 0 : aucune. */
    boundTo: t.uint32(),
  },
  "Modifier",
);
export type ModifierSchema = SchemaType<typeof ModifierSchema>;

/** Une cellule d'une carte créée, sur la grille de création. */
export const CreatedCardCellSchema = schema(
  {
    x: t.uint8(),
    y: t.uint8(),
    familyId: t.string(),
    /** Essence assignée ; vide : l'essence type de la famille. */
    essenceId: t.string(),
    powerIds: t.array("string"),
  },
  "CreatedCardCell",
);
export type CreatedCardCellSchema = SchemaType<typeof CreatedCardCellSchema>;

/** Une carte créée par un joueur : de quoi la refaire chez chaque client. */
export const CreatedCardSchema = schema(
  {
    id: t.string(),
    label: t.string(),
    cells: t.array(CreatedCardCellSchema),
  },
  "CreatedCard",
);
export type CreatedCardSchema = SchemaType<typeof CreatedCardSchema>;

export const MatchSchema = schema(
  {
    // --- La room ---
    phase: t.string().default("waiting"),
    /** Une entrée par réglage du lobby : en ajouter un ne change pas le schéma. */
    config: t.map("number"),
    seats: t.array(SeatSchema),

    // --- La partie ---
    /** Pas déjà joués. */
    tick: t.uint32(),
    /** Équipe qui a gagné ; vide tant que la partie se joue. */
    winnerTeamId: t.string(),
    clock: t.ref(ClockSchema),
    weather: t.ref(WeatherSchema),
    cardRules: t.ref(CardRulesSchema),
    players: t.map(PlayerSchema),
    cells: t.map(CellSchema),
    spores: t.map(SporeSchema),
    pickups: t.map(PickupSchema),
    modifiers: t.map(ModifierSchema),
    /** Dans l'ordre où la partie les a connues. */
    createdCards: t.array(CreatedCardSchema),
  },
  "Match",
);
export type MatchSchema = SchemaType<typeof MatchSchema>;
