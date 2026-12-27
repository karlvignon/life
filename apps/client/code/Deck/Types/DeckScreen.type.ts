import type { CardId } from "@/shared/content/cards/Card.type";
import type { Collection } from "./Collections.type";
import type { Message } from "../../Core/I18n/Message";

/** Ce que l'écran de composition du deck doit montrer. */
export interface DeckScreenState {
  readonly kind: "deck";
  /** Ce que le serveur garde ; `null` tant qu'il n'a pas répondu. */
  readonly collection: Collection | null;
  /** Le deck en cours de composition : rien n'est gardé avant `save`. */
  readonly deck: ReadonlyArray<CardId>;
  /** Une demande est partie : on attend la réponse du serveur. */
  readonly busy: boolean;
  /** Pourquoi la dernière demande n'a pas abouti ; `null` sinon. */
  readonly notice: Message | null;
}
