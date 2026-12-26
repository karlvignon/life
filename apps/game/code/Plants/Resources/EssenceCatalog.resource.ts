import { EssenceCatalog } from "@/server/src/content/catalogs/EssenceCatalog";
import { defineResource } from "../../Core/ECS/ComponentType";

export { EssenceCatalog };

export const EssenceCatalogResource = defineResource<EssenceCatalog>(
  "plants.essence-catalog",
);
