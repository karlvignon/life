import { BehaviorCatalog } from "@/server/src/content/catalogs/BehaviorCatalog";
import { defineResource } from "../../Core/ECS/ComponentType";

export { BehaviorCatalog };

export const BehaviorCatalogResource = defineResource<BehaviorCatalog>(
  "plants.behavior-catalog",
);
