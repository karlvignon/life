import type { CardPatternAnnotation } from "./Card.type";
import { assignedEssenceIds, computeCardCost } from "./CardCost";
import type { BehaviorInstance } from "../behaviors";
import type { BirthShapeId } from "../birthShapes";
import type { EssenceDefinition } from "../essenceDefinitions";
import type { CardPowerDefinition } from "./CardPower";
import type { GridPattern } from "./GridPattern";
import type { CardId, EssenceFamilyId } from "./CardCatalog.type";
import type { GridKind } from "../map/grid";
import { DEFAULT_GRID_KIND } from "../map/mapGrid";

type Essence = Readonly<EssenceDefinition>;

/** Le pouvoir qu'une carte behavior donne à une cellule vivante. */
export interface CardGraft {
  /** Le pouvoir, écrit pour la grille de la partie. */
  readonly power: CardPowerDefinition;
  /** Ce que la cellule porte une fois la carte jouée. */
  readonly behavior: Readonly<BehaviorInstance>;
}

export interface CardConfig {
  readonly id: CardId;
  readonly familyId: EssenceFamilyId;
  readonly label: string;
  readonly rulesText: string;
  readonly flavorText?: string;
  readonly patternAnnotations?: ReadonlyArray<CardPatternAnnotation>;
  readonly pattern: GridPattern;
  /** Type de grille pour lequel le motif est dessiné ; carrée par défaut. */
  readonly gridKind?: GridKind;
  /** Essence de la famille : celle des cases sans essence assignée. */
  readonly familyEssence: Essence;
  /**
   * Essences qui ne coûtent rien à la carte : l'essence type de chaque
   * famille. Celle de la famille de la carte par défaut.
   */
  readonly freeEssenceIds?: ReadonlySet<string>;
  readonly behaviors?: ReadonlyArray<Readonly<BehaviorInstance>>;
  /** Nombre de pouvoirs payants portés par la carte ou par ses cases. */
  readonly powerCount?: number;
  /** Carte à usage unique : elle quitte la main une fois jouée. */
  readonly consumable?: boolean;
  /** Carte de loot : elle se gagne en partie et n'entre dans aucun deck. */
  readonly loot?: boolean;
  /** Carte donnée à chaque joueur dans sa main de départ. */
  readonly inStartingHand?: boolean;
  /** Pouvoir donné à une cellule vivante, au lieu de poser des cellules. */
  readonly graft?: CardGraft;
  /** Capacité de la carte : un entier, 1 par défaut. */
  readonly capacity?: number;
  /** Carte du jeu dont celle-ci est un exemplaire ; elle-même par défaut. */
  readonly modelId?: CardId;
  /** Forme dans laquelle ses plantes naissent dans la partie. */
  readonly birthShape?: BirthShapeId;
}

/**
 * Carte résolue depuis une définition déclarative et les catalogues, pour un
 * type de grille, sans règle de simulation. Immuable une fois créée : motif,
 * texte et coût sont fixés à la construction du catalogue.
 */
export class Card {
  readonly id: CardId;
  /** Type de grille de son motif : ses cases sont des décalages de celle-ci. */
  readonly gridKind: GridKind;
  readonly pattern: GridPattern;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
  readonly patternAnnotations: ReadonlyArray<CardPatternAnnotation>;
  private readonly config: Omit<CardConfig, "behaviors">;

  constructor(config: CardConfig) {
    if (!config.id.trim()) {
      throw new RangeError("card id must not be empty");
    }
    const { capacity = 1 } = config;
    if (!Number.isSafeInteger(capacity) || capacity < 1) {
      throw new RangeError(`Card ${config.id} capacity must be at least 1`);
    }
    this.config = config;
    this.id = config.id;
    this.gridKind = config.gridKind ?? DEFAULT_GRID_KIND;
    this.pattern = config.pattern;
    this.patternAnnotations = freezePatternAnnotations(
      config.patternAnnotations ?? [],
      config.pattern.getBounds(),
    );
    const behaviors = config.behaviors ?? [];

    const behaviorIds = new Set<string>();
    for (const behavior of behaviors) {
      if (!behavior.behaviorId.trim() || behaviorIds.has(behavior.behaviorId)) {
        throw new RangeError(
          `Card ${config.id} behavior ids must be unique and non-empty`,
        );
      }
      behaviorIds.add(behavior.behaviorId);
    }
    this.behaviors = Object.freeze([...behaviors]);
  }

  get label(): string {
    return this.config.label;
  }

  get familyId(): EssenceFamilyId {
    return this.config.familyId;
  }

  /** Vrai pour une carte à usage unique, retirée de la main une fois jouée. */
  get consumable(): boolean {
    return this.config.consumable ?? false;
  }

  /** Vrai pour une carte qui se gagne en partie, hors de tout deck. */
  get loot(): boolean {
    return this.config.loot ?? false;
  }

  /** Vrai pour une carte donnée à chaque joueur au lancement. */
  get inStartingHand(): boolean {
    return this.config.inStartingHand ?? false;
  }

  /** Pouvoir que la carte donne à une cellule vivante ; null si elle en pose. */
  get graft(): CardGraft | null {
    return this.config.graft ?? null;
  }

  /** Capacité de la carte ; 1 pour presque toutes. */
  get capacity(): number {
    return this.config.capacity ?? 1;
  }

  /**
   * Carte behavior : distance de la case visée jusqu'où elle donne son
   * pouvoir. 0 pour une capacité de 1 : la case visée seule.
   */
  get graftRange(): number {
    return this.capacity - 1;
  }

  /**
   * Carte du jeu dont celle-ci est un exemplaire : ses textes sont les siens.
   * Son propre identifiant pour une carte qui n'est la copie de rien.
   */
  get modelId(): CardId {
    return this.config.modelId ?? this.id;
  }

  /** Un exemplaire de cette carte, pareil en tout sauf sa capacité. */
  copy(id: CardId, capacity: number): Card {
    return new Card({
      ...this.config,
      behaviors: this.behaviors,
      id,
      capacity,
      modelId: this.modelId,
    });
  }

  /**
   * Forme de naissance de ses plantes, celle que la partie donne à leur
   * famille ; null pour une carte qui n'en pose pas, ou dont l'essence se
   * reproduit autrement.
   */
  get birthShape(): BirthShapeId | null {
    return this.config.birthShape ?? null;
  }

  /** Essence principale, pour la présentation : celle de la première case. */
  get essence(): Essence {
    return this.pattern.getCells()[0]?.essence ?? this.config.familyEssence;
  }

  /** Essences payantes des cases, sans doublon : ni essence type de famille. */
  get assignedEssences(): ReadonlyArray<Essence> {
    const cells = this.pattern.getCells();
    const ids = assignedEssenceIds(
      cells.map(({ essence }) => ({ essenceId: essence.id })),
      this.config.freeEssenceIds ?? [this.config.familyEssence.id],
    );
    return ids.map(
      (id) => cells.find(({ essence }) => essence.id === id)!.essence,
    );
  }

  /** Toujours calculé depuis le contenu de la carte, jamais déclaré. */
  get staminaCost(): number {
    return computeCardCost({
      // Une carte behavior ne pose aucune cellule : elle n'en paie pas.
      cellFamilyIds: this.graft
        ? []
        : this.pattern.getCells().map(({ essence }) => essence.familyId),
      assignedEssenceCount: this.assignedEssences.length,
      // Une carte behavior paie son pouvoir autant de fois que sa capacité.
      powerCount:
        (this.config.powerCount ?? 0) * (this.graft ? this.capacity : 1),
    });
  }

  get rulesText(): string {
    return this.config.rulesText;
  }

  get flavorText(): string {
    return this.config.flavorText ?? "";
  }
}

function freezePatternAnnotations(
  annotations: ReadonlyArray<CardPatternAnnotation>,
  bounds: Readonly<{ width: number; height: number }>,
): ReadonlyArray<CardPatternAnnotation> {
  return Object.freeze(
    annotations.map(({ x, y, label, powerIds }) => {
      if (
        !Number.isSafeInteger(x) ||
        !Number.isSafeInteger(y) ||
        x < 0 ||
        y < 0 ||
        x >= bounds.width ||
        y >= bounds.height
      ) {
        throw new RangeError(
          "card pattern annotation must be inside its bounds",
        );
      }
      if (!label.trim()) {
        throw new RangeError("card pattern annotation label must not be empty");
      }
      return Object.freeze({
        x,
        y,
        label,
        ...(powerIds && { powerIds: Object.freeze([...powerIds]) }),
      });
    }),
  );
}
