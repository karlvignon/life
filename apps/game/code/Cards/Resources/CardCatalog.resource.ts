import {
  CardCatalog,
  SELECTABLE_ESSENCE_FAMILY_IDS,
  type CardCatalogOptions,
} from "@/server/src/content/cards/CardCatalog";
import { defineResource } from "../../Core/ECS/ComponentType";

export { CardCatalog, SELECTABLE_ESSENCE_FAMILY_IDS, type CardCatalogOptions };

export const CardCatalogResource = defineResource<CardCatalog>("cards.catalog");
