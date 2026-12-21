import { assignedEssenceIds, computeCardCost } from "@/shared/cards/CardCost";
import type { BehaviorInstance, EssenceDefinition } from "../../Plants/main";
import type { Pattern } from "../Factory/PatternFactory/Pattern.component";
import type { CardPatternAnnotation } from "../../../../shared/cards/Card.type";
import type { CardId, EssenceFamilyId } from "../Types/CardUi.type";

type Essence = Readonly<EssenceDefinition>;

export interface CardConfig {
  readonly id: CardId;
  readonly familyId: EssenceFamilyId;
  readonly label: string;
  /** Une fonction est relue à chaque accès, pour un texte qui suit la partie. */
  readonly rulesText: string | (() => string);
  readonly flavorText?: string;
  readonly patternAnnotations?: ReadonlyArray<CardPatternAnnotation>;
  readonly pattern: Pattern;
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
  /** Carte à usage unique : elle quitte la main une fois posée. */
  readonly consumable?: boolean;
  /** Carte donnée à chaque joueur dans sa main de départ. */
  readonly inStartingHand?: boolean;
}

/**
 * Carte résolue depuis une définition déclarative et les catalogues, sans
 * règle de simulation. Ses données sont immuables, sauf le motif, le texte et
 * donc le coût d'une carte « Birth pattern », qui suivent la forme de
 * naissance courante.
 */
export class Card {
  readonly id: CardId;
  readonly pattern: Pattern;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
  readonly patternAnnotations: ReadonlyArray<CardPatternAnnotation>;
  private readonly config: Omit<CardConfig, "behaviors">;

  constructor(config: CardConfig) {
    if (!config.id.trim()) {
      throw new RangeError("card id must not be empty");
    }
    this.config = config;
    this.id = config.id;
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

  /** Vrai pour une carte à usage unique, retirée de la main une fois posée. */
  get consumable(): boolean {
    return this.config.consumable ?? false;
  }

  /** Vrai pour une carte donnée à chaque joueur au lancement. */
  get inStartingHand(): boolean {
    return this.config.inStartingHand ?? false;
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
      cellCount: this.pattern.getCells().length,
      assignedEssenceCount: this.assignedEssences.length,
      powerCount: this.config.powerCount ?? 0,
    });
  }

  get rulesText(): string {
    const { rulesText } = this.config;
    return typeof rulesText === "function" ? rulesText() : rulesText;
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
    annotations.map(({ x, y, label }) => {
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
      return Object.freeze({ x, y, label });
    }),
  );
}
