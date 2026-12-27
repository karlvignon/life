import type { EssenceId } from "@/shared/content/essences";
import { defineComponent } from "../../Core/ECS/ComponentType";

export interface EssenceRefComponent {
  readonly essenceId: EssenceId;
}

export const EssenceRefComponentType =
  defineComponent<EssenceRefComponent>("plants.essence-ref");
