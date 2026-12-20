import type { CellBehaviorDefinition as CardBehaviorDefinition } from "@/shared/contracts/Behavior";
import type {
  CycleHookContext,
  HookTileSnapshot,
  MapEffect,
} from "../../Types/Lifecycle.type";
import type { CellRotation as PlaceableRotation } from "@/shared/contracts/Grid";
import {
  TileBehavior,
  validateInheritanceScore,
} from "./TileBehavior.component";

export type FormationHealBehaviorDefinition = Extract<
  CardBehaviorDefinition,
  { readonly type: "formation-heal" }
>;

interface RelativeOffset {
  readonly offsetX: number;
  readonly offsetY: number;
}

/** Soigne une cible lorsqu'un motif orienté de cellules compatibles est complet. */
export class FormationHealBehavior extends TileBehavior {
  readonly id: string;
  readonly inheritableScore: number;
  private readonly definition: FormationHealBehaviorDefinition;

  constructor(definition: FormationHealBehaviorDefinition) {
    super();
    validateDefinition(definition);

    this.id = definition.id;
    this.inheritableScore = definition.inheritableScore;
    this.definition = freezeDefinition(definition);
    Object.freeze(this);
  }

  onCycle(context: CycleHookContext): ReadonlyArray<MapEffect> {
    if (context.cycle % this.definition.every !== 0) {
      return [];
    }

    const requiredEssenceId =
      this.definition.requiredEssenceId ?? context.self.essenceId;
    const formationIsComplete = this.definition.requiredNeighbors.every(
      (offset) => {
        const neighbor = getTileAtOffset(context, offset);

        return (
          neighbor !== null &&
          neighbor.essenceId === requiredEssenceId &&
          neighbor.rotation === context.self.rotation &&
          neighbor.behaviorIds.includes(this.id)
        );
      },
    );

    if (!formationIsComplete) {
      return [];
    }

    const targetOffset = rotateOffset(
      this.definition.target,
      context.self.rotation,
    );
    const target = context.map.getTile(
      context.self.x + targetOffset.offsetX,
      context.self.y + targetOffset.offsetY,
    );
    if (!target) {
      return [];
    }

    return [
      {
        type: "heal",
        target: { x: target.x, y: target.y },
        amount: this.definition.amount,
      },
    ];
  }

  protected withInheritanceScore(score: number): TileBehavior {
    return new FormationHealBehavior({
      ...this.definition,
      inheritableScore: score,
    });
  }
}

function getTileAtOffset(
  context: CycleHookContext,
  offset: RelativeOffset,
): HookTileSnapshot | null {
  const rotatedOffset = rotateOffset(offset, context.self.rotation);
  return context.map.getTile(
    context.self.x + rotatedOffset.offsetX,
    context.self.y + rotatedOffset.offsetY,
  );
}

function rotateOffset(
  offset: RelativeOffset,
  rotation: PlaceableRotation,
): RelativeOffset {
  switch (rotation) {
    case 90:
      return { offsetX: -offset.offsetY, offsetY: offset.offsetX };
    case 180:
      return { offsetX: -offset.offsetX, offsetY: -offset.offsetY };
    case 270:
      return { offsetX: offset.offsetY, offsetY: -offset.offsetX };
    default:
      return offset;
  }
}

function validateDefinition(definition: FormationHealBehaviorDefinition): void {
  if (!definition.id.trim()) {
    throw new RangeError("formation heal behavior id must not be empty");
  }
  validateInheritanceScore(definition.inheritableScore);
  if (!Number.isSafeInteger(definition.every) || definition.every <= 0) {
    throw new RangeError("formation heal cycle interval must be positive");
  }
  if (!Number.isFinite(definition.amount) || definition.amount < 0) {
    throw new RangeError("formation heal amount must be non-negative");
  }
  validateOffset(definition.target, "target");
  if (definition.requiredNeighbors.length === 0) {
    throw new RangeError("formation heal requires at least one neighbor");
  }

  const neighborKeys = new Set<string>();
  for (const neighbor of definition.requiredNeighbors) {
    validateOffset(neighbor, "neighbor");
    const key = `${neighbor.offsetX},${neighbor.offsetY}`;
    if (neighborKeys.has(key)) {
      throw new RangeError("formation heal neighbor offsets must be unique");
    }
    neighborKeys.add(key);
  }

  if (
    definition.requiredEssenceId !== undefined &&
    !definition.requiredEssenceId.trim()
  ) {
    throw new RangeError(
      "formation heal required essence id must not be empty",
    );
  }
}

function validateOffset(offset: RelativeOffset, label: string): void {
  if (
    !Number.isSafeInteger(offset.offsetX) ||
    !Number.isSafeInteger(offset.offsetY)
  ) {
    throw new RangeError(
      `formation heal ${label} offsets must be safe integers`,
    );
  }
}

function freezeDefinition(
  definition: FormationHealBehaviorDefinition,
): FormationHealBehaviorDefinition {
  return Object.freeze({
    ...definition,
    target: Object.freeze({ ...definition.target }),
    requiredNeighbors: Object.freeze(
      definition.requiredNeighbors.map((neighbor) =>
        Object.freeze({ ...neighbor }),
      ),
    ),
  });
}
