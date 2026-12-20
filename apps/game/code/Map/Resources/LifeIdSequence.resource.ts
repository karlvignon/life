import { defineResource } from "../../Core/ECS/ComponentType";

export class LifeIdSequence {
  private sequence = 0;

  next(): string {
    return `life:${++this.sequence}`;
  }

  observe(lifeId: string): void {
    if (!lifeId.startsWith("life:")) return;
    const value = Number(lifeId.slice(5));
    if (Number.isSafeInteger(value) && value > this.sequence) {
      this.sequence = value;
    }
  }
}

export const LifeIdSequenceResource = defineResource<LifeIdSequence>(
  "map.life-id-sequence",
);
