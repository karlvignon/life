import type { EssenceId } from "@/server/src/content/essences";
import { defineComponent } from "../../Core/ECS/ComponentType";

export interface EssenceRefComponent {
  readonly essenceId: EssenceId;
}

export const EssenceRefComponentType =
  defineComponent<EssenceRefComponent>("plants.essence-ref");
