import { createCardId } from "../../../../shared/cards/Card.catalog";
import type { Essence } from "../../Plants/Components/Essences/Essence.component";
import type { TileBehavior } from "../../Plants/Components/Behaviors/TileBehavior.component";
import type { Pattern } from "../Factory/PatternFactory/Pattern.component";
import type { CardPatternAnnotation } from "../../../../shared/cards/Card.type";
import type { CardId, EssenceFamilyId } from "../Types/CardUi.type";

export interface CardConfig {
  readonly familyId: EssenceFamilyId;
  readonly label: string;
  readonly staminaCost: number;
  readonly rulesText: string;
  readonly flavorText?: string;
  readonly patternAnnotations?: ReadonlyArray<CardPatternAnnotation>;
  readonly pattern: Pattern;
  readonly essence: Essence;
  readonly behaviors?: ReadonlyArray<TileBehavior>;
}

/** Carte résolue depuis une définition déclarative et les catalogues. */
export class Card {
  readonly pattern: Pattern;
  readonly essence: Essence;
  readonly behaviors: ReadonlyArray<TileBehavior>;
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
      if (!behavior.id.trim() || behaviorIds.has(behavior.id)) {
        throw new RangeError(
          `Card ${config.familyId} behavior ids must be unique and non-empty`,
        );
      }
      behaviorIds.add(behavior.id);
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
    return this.config.rulesText;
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
