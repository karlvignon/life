import type { CustomCardDraft } from "@/server/src/content/cards/CustomCard";
import { defineResource } from "../../Core/ECS/ComponentType";

/**
 * Cartes créées par les joueurs depuis le lancement, dans l'ordre de leur
 * création. Le catalogue garde les cartes résolues ; cette liste garde ce
 * qui suffit à les refaire ailleurs : le brouillon, identifiant compris.
 *
 * Seul écrivain : la réplication (`net.replication-apply`).
 */
export const CreatedCardsResource = defineResource<CustomCardDraft[]>(
  "cards.created-cards",
);
