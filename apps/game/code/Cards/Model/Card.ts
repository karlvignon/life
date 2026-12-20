import { createCardId } from "../../../../shared/cards/Card.catalog";
import type { BehaviorInstance, EssenceDefinition } from "../../Plants/main";
import type { Pattern } from "../Factory/PatternFactory/Pattern.component";
import type { CardPatternAnnotation } from "../../../../shared/cards/Card.type";
import type { CardId, EssenceFamilyId } from "../Types/CardUi.type";

export interface CardConfig {
  readonly familyId: EssenceFamilyId;
  readonly label: string;
  readonly staminaCost: number;
  /** Une fonction est relue à chaque accès, pour un texte qui suit la partie. */
  readonly rulesText: string | (() => string);
  readonly flavorText?: string;
  readonly patternAnnotations?: ReadonlyArray<CardPatternAnnotation>;
  readonly pattern: Pattern;
  readonly essence: Readonly<EssenceDefinition>;
  readonly behaviors?: ReadonlyArray<Readonly<BehaviorInstance>>;
}

/**
 * Carte résolue depuis une définition déclarative et les catalogues, sans
 * règle de simulation. Ses données sont immuables, sauf le motif et le texte
 * d'une carte « Birth pattern » qui suivent la forme de naissance courante.
 */
export class Card {
  readonly pattern: Pattern;
  readonly essence: Readonly<EssenceDefinition>;
  readonly behaviors: ReadonlyArray<Readonly<BehaviorInstance>>;
  readonly patternAnnotations: ReadonlyArray<CardPatternAnnotation>;
  private readonly config: Omit<CardConfig, "behaviors">;

  constructor(config: CardConfig) {
    this.config = config;
    this.pattern = config.pattern;
    this.essence = config.essence;
    this.patternAnnotations = freezePatternAnnotations(
      config.patternAnnotations ?? [],
      config.pattern.getBounds(),
    );
    const behaviors = config.behaviors ?? [];

    const behaviorIds = new Set<string>();
    for (const behavior of behaviors) {
      if (!behavior.behaviorId.trim() || behaviorIds.has(behavior.behaviorId)) {
        throw new RangeError(
          `Card ${config.familyId} behavior ids must be unique and non-empty`,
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

  get staminaCost(): number {
    return this.config.staminaCost;
  }

  get rulesText(): string {
    const { rulesText } = this.config;
    return typeof rulesText === "function" ? rulesText() : rulesText;
  }

  get flavorText(): string {
    return this.config.flavorText ?? "";
  }

  get id(): CardId {
    return createCardId(this.config.familyId, this.pattern.id);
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
